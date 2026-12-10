// Regression tests for the homepage latest-feed refresh script.
//
// The lead story and recent list in #latest-feed are pre-rendered into index.html by
// scripts/build_latest_investigations.py and refreshed in the browser by
// /assets/js/latest-feed-v2.js, which index.html loads from a <script src> tag
// (no inline JS: the site CSP omits 'unsafe-inline'). If the two renderers
// ever disagreed, a refresh would visibly re-lay out the list (a layout
// shift). These tests run the real script against a DOM built from the
// committed index.html and check:
//   1. JS rendering of the committed JSON equals the pre-rendered rows.
//   2. An unchanged feed leaves the pre-rendered DOM untouched.
//   3. Only a JSON with a strictly newer feed revision replaces the rows:
//      older (stale cache), equal, missing or malformed revisions never do,
//      even when the rows differ.
//   4. Failed, malformed, or empty JSON keeps the pre-rendered rows.
//   5. Without fetch(), the pre-rendered rows stay.
//   6. Deployment transition: HTML and scripts are cached separately, so the
//      renderer is a versioned asset. The current page loads only the -v2
//      file; the previous row renderer stays, frozen, at its old path for
//      cached copies of the previous homepage, and the two are never mixed.
//   7. Header home link: pages/home.js cancels every click on #main-logo
//      (the five-click shortcut). The wordmark is one image, so the link
//      keeps a separate target over the lettering that still navigates.
//
// Run: npm run test:feed
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const feedJson = JSON.parse(fs.readFileSync(path.join(root, 'latest-investigations.json'), 'utf8'));
const committed = feedJson.revision;
assert.match(committed, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, 'committed JSON needs a feed revision');
assert.ok(html.includes(`data-feed-revision="${committed}"`), 'index.html revision must match the JSON');
const shift = (rev, seconds) => new Date(Date.parse(rev) + seconds * 1000).toISOString().replace('.000Z', 'Z');
const NEWER = shift(committed, 3 * 3600);
const OLDER = shift(committed, -3 * 3600);

// A feed with one extra story on top: rows that differ from the page.
function withNewStory(revision) {
  const f = structuredClone(feedJson);
  f.items.unshift({
    title: 'A brand-new investigation', link: 'https://investigations.restoring-democracy.org/p/brand-new',
    date: '2026-11-14', dateLabel: 'Nov 14', category: 'Surveillance', categorySource: 'section',
  });
  if (revision === undefined) delete f.revision; else f.revision = revision;
  return f;
}

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const CURRENT_SCRIPT = 'assets/js/latest-feed-v2.js';
// The row renderer that shipped with the previous homepage. Frozen: browsers and
// the CDN may still hold that page, and it loads this exact path.
const LEGACY_SCRIPT = 'assets/js/latest-feed.js';
const LEGACY_SHA256 = '7452d61f3750f7223a0eab13d9eb5a2c7726394e457267c75eb17209b9866dc2';
const feedTag = scripts.find(([, attrs]) => /\bsrc="\/assets\/js\/latest-feed-v2\.js"/.test(attrs));
assert.ok(feedTag, 'index.html must load /assets/js/latest-feed-v2.js');
assert.equal(feedTag[2].trim(), '', 'the feed script tag must not carry inline code');
assert.match(feedTag[1], /data-cfasync="false"/, 'feed script must opt out of Rocket Loader deferral');
const feedCode = fs.readFileSync(path.join(root, CURRENT_SCRIPT), 'utf8');
assert.ok(feedCode.includes("'/latest-investigations.json'"), 'latest-feed-v2.js must fetch the feed JSON');
const legacyCode = fs.readFileSync(path.join(root, LEGACY_SCRIPT), 'utf8');
// A cached copy of the previous homepage, reduced to what its renderer reads.
const legacyPage = revision => `<!DOCTYPE html><html><body><p id="feed-status" class="sr-only" role="status"></p>`
  + `<div id="latest-feed" data-feed-revision="${revision}"></div></body></html>`;

function rowsHTML(list) {
  // Element children only: the generator markers are comments.
  return [...list.children].map(el => el.outerHTML).join('');
}

async function run({ json, status = 200, noFetch = false, mutate, code = feedCode, page = html } = {}) {
  const { window, document } = parseHTML(page);
  const list = document.getElementById('latest-feed');
  if (mutate) mutate(list, document);
  const before = [...list.children];
  const sandbox = { window, document, console };
  if (!noFetch) {
    const fetch = async () => ({
      ok: status >= 200 && status < 300,
      json: async () => (typeof json === 'string' ? JSON.parse(json) : json),
    });
    window.fetch = fetch;
    sandbox.fetch = fetch;
  } else {
    delete window.fetch;
  }
  vm.runInNewContext(code, sandbox);
  await new Promise(resolve => setTimeout(resolve, 20));
  return {
    list, before, document, revision: list.getAttribute('data-feed-revision'),
    untouched: before.length === list.children.length && before.every((el, i) => el === list.children[i]),
    status: document.getElementById('feed-status').textContent,
  };
}

const tests = {
  async 'pre-rendered rows match what the script renders from the same JSON'() {
    const { list: staticList } = await run({ noFetch: true });
    const staticRows = rowsHTML(staticList);
    assert.equal(staticList.querySelectorAll('a.feed-link').length, Math.min(5, feedJson.items.length));
    assert.equal(staticList.querySelectorAll('.lead-story a.feed-link').length, 1, 'exactly one lead story');
    // Force a client render by starting from the no-feed fallback.
    const { list } = await run({
      json: feedJson,
      mutate: l => { l.innerHTML = '<p class="feed-empty">fallback</p>'; },
    });
    assert.equal(rowsHTML(list), staticRows);
  },

  async 'unchanged feed leaves the DOM untouched and silent'() {
    const r = await run({ json: feedJson });
    assert.ok(r.untouched, 'rows were replaced although the feed was unchanged');
    assert.equal(r.status, '');
    assert.equal(r.revision, committed);
  },

  async 'fresh HTML receiving older cached JSON keeps the newer rows'() {
    const r = await run({ json: withNewStory(OLDER) });
    assert.ok(r.untouched, 'stale JSON replaced newer HTML');
    assert.equal(r.status, '');
    assert.equal(r.revision, committed);
  },

  async 'equal revision never replaces the rows, even if they differ'() {
    const r = await run({ json: withNewStory(committed) });
    assert.ok(r.untouched);
    assert.equal(r.revision, committed);
  },

  async 'older HTML receiving a newer feed updates and announces it'() {
    const r = await run({ json: withNewStory(NEWER) });
    assert.ok(!r.untouched);
    const rows = r.list.querySelectorAll('a.feed-link');
    assert.equal(rows.length, 5);
    assert.equal(r.list.querySelector('.lead-title a').textContent, 'A brand-new investigation');
    assert.equal(r.list.querySelector('.lead-date time').textContent, 'Nov. 14, 2026');
    assert.equal(r.list.querySelector('.lead-summary'), null, 'a lead without a summary renders no empty paragraph');
    // The previous lead moves into the list once; it is never shown twice.
    assert.equal(r.list.querySelectorAll(`a[href="${feedJson.items[0].link}"]`).length, 1);
    assert.equal(r.list.querySelector('.recent-list a').getAttribute('href'), feedJson.items[0].link);
    assert.equal(r.status, 'Latest investigations updated.');
    assert.equal(r.revision, NEWER);
  },

  async 'newer revision with identical rows changes no DOM nodes'() {
    const r = await run({ json: { ...feedJson, revision: NEWER } });
    assert.ok(r.untouched);
    assert.equal(r.status, '');
    assert.equal(r.revision, NEWER);
  },

  async 'fewer items in a newer feed still render'() {
    const r = await run({ json: { revision: NEWER, items: feedJson.items.slice(0, 3) } });
    assert.equal(r.list.querySelectorAll('a.feed-link').length, 3);
  },

  async 'a corrected headline with a newer revision is picked up'() {
    const edited = structuredClone(feedJson);
    edited.items[2].title += ' (corrected)';
    edited.revision = NEWER;
    const r = await run({ json: edited });
    assert.ok(!r.untouched);
    assert.match(r.list.querySelectorAll('.recent-title')[1].textContent, /\(corrected\)$/);
  },

  async 'a corrected lead summary with a newer revision is picked up'() {
    const edited = structuredClone(feedJson);
    edited.items[0].summary = 'A corrected summary.';
    edited.revision = NEWER;
    const r = await run({ json: edited });
    assert.ok(!r.untouched);
    assert.equal(r.list.querySelector('.lead-summary').textContent, 'A corrected summary.');
  },

  async 'changes below the rows shown on the page do not touch the DOM'() {
    if (feedJson.items.length < 6) return;
    const edited = structuredClone(feedJson);
    edited.items[5].title += ' (corrected)';
    edited.items[1].summary = 'List summaries are not displayed.';
    edited.revision = NEWER;
    const r = await run({ json: edited });
    assert.ok(r.untouched);
    assert.equal(r.status, '');
  },

  async 'a single story renders as a lead with no empty list'() {
    const r = await run({ json: { revision: NEWER, items: feedJson.items.slice(0, 1) } });
    assert.equal(r.list.querySelectorAll('a.feed-link').length, 1);
    assert.equal(r.list.querySelector('.recent'), null);
  },

  async 'missing or malformed JSON revisions cannot replace the rows'() {
    for (const bad of [undefined, null, '', 'latest', '2026-11-14', '2026-11-14T03:00:00+00:00',
      '9999-99-99T99:99:99Z', 1794624000000, { t: NEWER }]) {
      const r = await run({ json: withNewStory(bad) });
      assert.ok(r.untouched, `JSON revision ${JSON.stringify(bad)} replaced the rows`);
      assert.equal(r.revision, committed);
    }
  },

  async 'missing or malformed page revision is never overwritten'() {
    for (const [label, mutate] of [
      ['missing', l => l.removeAttribute('data-feed-revision')],
      ['malformed', l => l.setAttribute('data-feed-revision', 'garbage')],
    ]) {
      const r = await run({ json: withNewStory(NEWER), mutate });
      assert.ok(r.untouched, `${label} page revision: rows replaced`);
    }
  },

  async 'no-feed fallback is replaced by a valid feed'() {
    const r = await run({
      json: withNewStory(OLDER),
      mutate: l => { l.innerHTML = '<p class="feed-empty">fallback</p>'; },
    });
    assert.equal(r.list.querySelectorAll('a.feed-link').length, 5);
  },

  async 'failures keep the pre-rendered rows'() {
    for (const [label, opts] of [
      ['HTTP 503', { json: feedJson, status: 503 }],
      ['bad JSON', { json: '{not json' }],
      ['empty items', { json: { items: [] } }],
      ['off-site links only', { json: { items: [{ title: 'x', link: 'https://example.com/p/x' }] } }],
      ['no fetch()', { noFetch: true }],
    ]) {
      const r = await run(opts);
      assert.ok(r.untouched, `${label}: rows changed`);
      assert.equal(r.status, '', `${label}: status announced`);
    }
  },

  // ── Deployment transition ────────────────────────────────────────────────
  async 'the homepage loads only the versioned renderer, never the legacy path'() {
    const feedScripts = scripts.map(([, attrs]) => (attrs.match(/\bsrc="([^"]+)"/) || [])[1])
      .filter(src => src && /latest-feed/.test(src));
    assert.deepEqual(feedScripts, ['/assets/js/latest-feed-v2.js']);
  },

  async 'the legacy renderer is still served, unchanged, at its old path'() {
    assert.equal(crypto.createHash('sha256').update(legacyCode).digest('hex'), LEGACY_SHA256,
      `${LEGACY_SCRIPT} is frozen for cached copies of the previous homepage; put new behaviour in a new versioned file`);
    assert.notEqual(legacyCode, feedCode);
  },

  async 'new HTML with the current JSON keeps its lead and four recent stories'() {
    const r = await run({ json: feedJson });
    assert.ok(r.untouched);
    assert.equal(r.list.querySelectorAll('.lead-story').length, 1);
    assert.equal(r.list.querySelectorAll('.recent-list a.feed-link').length, Math.min(4, feedJson.items.length - 1));
    assert.equal(r.list.querySelectorAll('a.feed-item').length, 0, 'no legacy rows on the new page');
  },

  async 'new HTML still updates in the new markup when a newer feed arrives'() {
    const r = await run({ json: withNewStory(NEWER) });
    assert.equal(r.list.querySelector('.lead-title a').textContent, 'A brand-new investigation');
    assert.equal(r.list.querySelectorAll('.recent-list a.feed-link').length, 4);
    assert.equal(r.list.querySelectorAll('a.feed-item').length, 0);
    assert.equal(r.revision, NEWER);
  },

  async 'cached previous HTML with the legacy renderer still works against the current JSON'() {
    // The JSON is shared by both page versions and now carries "summary" fields.
    const first = await run({ code: legacyCode, page: legacyPage(committed), json: feedJson });
    const rows = first.list.querySelectorAll('a.feed-item.feed-row');
    assert.equal(rows.length, Math.min(11, feedJson.items.length));
    assert.equal(rows[0].querySelector('.feed-title').textContent, feedJson.items[0].title);
    assert.equal(first.list.querySelectorAll('.lead-story, .recent-list').length, 0, 'legacy page must not receive new markup');
    assert.ok(!first.list.textContent.includes(feedJson.items[0].summary || '\u0000'), 'legacy rows carry no summary');
    // That page, as rendered, then behaves as before: unchanged feed is a no-op, a newer one updates.
    const rendered = first.document.toString();
    const same = await run({ code: legacyCode, page: rendered, json: feedJson });
    assert.ok(same.untouched);
    const newer = await run({ code: legacyCode, page: rendered, json: withNewStory(NEWER) });
    assert.equal(newer.list.querySelector('a.feed-item .feed-title').textContent, 'A brand-new investigation');
    assert.equal(newer.revision, NEWER);
  },

  async 'why the paths differ: each renderer overwrites the other page with the wrong markup'() {
    // Same JSON, same revision, mismatched script. Neither renderer finds its own
    // rows, so it treats the list as empty and replaces it. This is the mixed-cache
    // failure; it cannot happen while each page requests its own path.
    const legacyOnNew = await run({ code: legacyCode, json: feedJson });
    assert.equal(legacyOnNew.list.querySelectorAll('.lead-story').length, 0);
    assert.equal(legacyOnNew.list.querySelectorAll('a.feed-item').length, Math.min(11, feedJson.items.length));
    const seeded = await run({ code: legacyCode, page: legacyPage(committed), json: feedJson });
    const newOnLegacy = await run({ code: feedCode, page: seeded.document.toString(), json: feedJson });
    assert.equal(newOnLegacy.list.querySelectorAll('a.feed-item').length, 0);
  },

  // ── Header home link ─────────────────────────────────────────────────────
  async 'a click on the wordmark lettering still follows the home link'() {
    const { window, document } = parseHTML(html);
    const homeJs = fs.readFileSync(path.join(root, 'assets', 'js', 'pages', 'home.js'), 'utf8');
    vm.runInNewContext(homeJs, { window, document, navigator: {}, setTimeout, clearTimeout });
    const link = document.querySelector('nav a[href="/"]');
    const logo = link.querySelector('#main-logo');
    const target = link.querySelector('.home-link-target');
    assert.ok(logo && target, 'home link needs the wordmark image and a separate link target');
    const click = el => {
      const ev = new window.Event('click', { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    assert.equal(click(target), false, 'the lettering target must not be cancelled by home.js');
    assert.equal(click(link), false, 'keyboard activation of the link must navigate');
    assert.equal(click(logo), true, 'the shutter keeps the five-click shortcut');
    // One accessible name, from the image alone; the target adds nothing to it.
    assert.equal(link.querySelectorAll('img').length, 1);
    assert.equal(logo.getAttribute('alt'), "Restoring Democracy's Promise home");
    assert.equal(target.getAttribute('aria-hidden'), 'true');
    assert.equal(link.textContent.trim(), '');
    assert.match(html, /\.home-link-target\s*\{[^}]*position:\s*absolute/, 'the target must overlay the artwork');
  },

  async 'markup is escaped'() {
    const evil = { revision: NEWER, items: [{ title: '<img src=x onerror=alert(1)>', link: 'https://investigations.restoring-democracy.org/p/x"y', categorySource: 'section', category: '<b>c</b>' }] };
    const r = await run({ json: evil });
    assert.equal(r.list.querySelectorAll('img, b').length, 0);
    assert.equal(r.list.querySelector('a.feed-link').getAttribute('href'), 'https://investigations.restoring-democracy.org/p/x"y');
  },
};

(async () => {
  let failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try { await fn(); console.log(`ok - ${name}`); }
    catch (err) { failed++; console.error(`not ok - ${name}\n${err.stack}`); }
  }
  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();
