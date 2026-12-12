// Regression tests for the About page's shared header and page script.
//
// /about/ carries the homepage's header: the same markup, and the same
// header rules in its own inline <style> (the stylesheet is cached separately
// from the HTML, so the page ships what it needs). These tests compare the
// committed about/index.html with the committed index.html, and run the real
// /assets/js/pages/about-v2.js against the page:
//   1. The header markup matches the homepage's, control for control. The
//      only differences allowed are the homepage-relative Standards link
//      (/#standards) and aria-current on About.
//   2. The header and masthead CSS rules match the homepage's.
//   3. The wordmark appears once, in the header; the masthead is text only.
//   4. The shutter handler never cancels the lettering's home link, and
//      exactly the fifth quick shutter activation opens /vault.html.
//   5. The hamburger opens and closes the mobile menu.
//   6. The header share controls work: native share, clipboard fallback,
//      and a status message in a polite live region.
//   7. Mixed caches: HTML and JavaScript are cached separately, so the page
//      loads its script from a versioned path (about-v2.js) and the previous
//      script stays, frozen, at its old path (about.js) for cached copies of
//      the previous page. Each page asks only for the script written for it.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:about
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const aboutHtml = read('about', 'index.html');
const homeHtml = read('index.html');
const PAGE_SCRIPT = '/assets/js/pages/about-v2.js';
const aboutJs = read('assets', 'js', 'pages', 'about-v2.js');
// The script that shipped with the previous About page. Frozen: browsers and
// the CDN can hold that page for hours after a deploy, and it asks for this path.
const LEGACY_SCRIPT = '/assets/js/pages/about.js';
const LEGACY_SHA256 = '4e4003dc9219f115cea0cee5605ffa269a555d13082f2413c3028d55663a9cc2';
const legacyJs = read('assets', 'js', 'pages', 'about.js');
const actionsJs = read('assets', 'js', 'actions.js');

const HOME_NAME = "Restoring Democracy's Promise home";

// The About page as it was before it took the homepage header: the shutter
// image sits inside the home link, and the share button is in the hero. It
// loads the legacy script path.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="${HOME_NAME}"><span>RDP</span></a>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/about/">About</a></div></nav>
  <div aria-live="polite"><button id="share-about" type="button">Share this page</button><p id="share-status"></p></div>
  <div class="reveal"></div><button id="back-to-top"></button></body></html>`;

// ── Markup comparison ───────────────────────────────────────────────────────
// An element as tag, sorted attributes (class order and spacing ignored) and
// children; text is whitespace-collapsed and comments are dropped.
function shape(node) {
  if (node.nodeType === 3) {
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    return text ? { text } : null;
  }
  if (node.nodeType !== 1) return null;
  const attrs = {};
  for (const { name, value } of node.attributes) {
    attrs[name] = name === 'class' ? value.trim().split(/\s+/).sort().join(' ') : value.replace(/\s+/g, ' ').trim();
  }
  return {
    tag: node.tagName.toLowerCase(),
    attrs: Object.fromEntries(Object.entries(attrs).sort(([a], [b]) => a.localeCompare(b))),
    children: [...node.childNodes].map(shape).filter(Boolean),
  };
}

// ── CSS comparison ──────────────────────────────────────────────────────────
// The page's inline rules as "media|selector" -> declarations, with comments
// removed and whitespace collapsed. Handles one level of @media.
function inlineRules(html) {
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map();
  const squash = s => s.replace(/\s+/g, ' ').trim();
  const block = (text, media) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open === -1) break;
      let depth = 1, close = open + 1;
      while (close < text.length && depth) { if (text[close] === '{') depth++; else if (text[close] === '}') depth--; close++; }
      const selector = squash(text.slice(i, open));
      const body = text.slice(open + 1, close - 1);
      if (selector.startsWith('@media')) block(body, selector);
      else rules.set(`${media}|${selector}`, squash(body));
      i = close;
    }
  };
  block(css, '');
  return rules;
}

// ── Running the page script ────────────────────────────────────────────────────────
function load({ page = aboutHtml, code = aboutJs, share, clipboard } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const location = { href: 'https://restoring-democracy.org/about/' };
  const window = { addEventListener() {}, scrollY: 0, scrollTo() {}, location };
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) navigator.clipboard = { writeText: clipboard };
  const context = {
    window, document, navigator,
    IntersectionObserver: class { observe() {} unobserve() {} },
    setTimeout: fn => timers.push(fn), clearTimeout() {},
  };
  vm.runInNewContext(code, context);
  const click = (el, init = {}) => {
    const ev = new Event('click', { bubbles: true, cancelable: true });
    Object.assign(ev, init);
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  return {
    document, location, click, context,
    shutter: document.getElementById('main-logo'),
    link: document.querySelector('nav a[href="/"]'),
    status: () => document.getElementById('share-status').textContent,
    activate(n) { for (let i = 0; i < n; i++) click(document.getElementById('main-logo')); },
    // Runs pending timers: the one-second pause that ends a run of shutter
    // activations, and the delay that clears the share message.
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const about = parseHTML(aboutHtml).document;
const home = parseHTML(homeHtml).document;

const tests = {
  'the header markup is the homepage header, control for control'() {
    const aboutNav = about.querySelector('nav.nav-bar').cloneNode(true);
    const homeNav = home.querySelector('nav.nav-bar').cloneNode(true);
    // The two allowed differences, removed before comparing.
    const current = aboutNav.querySelectorAll('[aria-current]');
    assert.equal(current.length, 2, 'About is marked current in the desktop nav and in the mobile menu');
    for (const el of current) {
      assert.equal(el.getAttribute('aria-current'), 'page');
      assert.equal(el.getAttribute('href'), '/about/');
      el.removeAttribute('aria-current');
    }
    const standards = homeNav.querySelectorAll('a[href="#standards"]');
    assert.equal(standards.length, 2, 'the homepage links to its own Standards section twice');
    for (const el of standards) el.setAttribute('href', '/#standards');
    assert.deepEqual(shape(aboutNav), shape(homeNav));
  },

  'the spacer under the fixed header matches the homepage'() {
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(about), spacer(home));
    assert.equal(spacer(about).attrs.class, 'h-16 lg:h-[68px]');
  },

  'the header and masthead rules match the homepage'() {
    const mine = inlineRules(aboutHtml);
    const theirs = inlineRules(homeHtml);
    const shared = key => /\.home-(brand|wordmark|nav|masthead)/.test(key);
    const pick = rules => Object.fromEntries([...rules].filter(([key]) => shared(key)).sort());
    assert.ok(Object.keys(pick(theirs)).length >= 10, 'the homepage still defines its header rules inline');
    assert.deepEqual(pick(mine), pick(theirs));
  },

  'the page loads the action dispatcher, its own script, and no homepage feed code'() {
    const srcs = [...about.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT, 'https://gc.zgo.at/count.js']);
    assert.ok(about.querySelector('script[src="/assets/js/actions.js"]').hasAttribute('defer'));
    assert.equal(about.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.match(actionsJs, /shareThisPage:\s*function/, 'shareThisPage is a registered action');
  },

  'the wordmark appears once, in the header, and the masthead is text only'() {
    const wordmarks = [...about.querySelectorAll('img')].filter(img => /rdp-wordmark-gold-header/.test(img.getAttribute('src')));
    assert.equal(wordmarks.length, 2, 'one file, drawn once in each of the two header controls');
    assert.ok(wordmarks.every(img => img.closest('nav.nav-bar')));
    const masthead = about.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button').length, 0);
    assert.equal(about.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(h1.textContent.trim(), "About Restoring Democracy's Promise");
    assert.equal(h1.getAttribute('class'), home.querySelector('header.home-masthead h1').getAttribute('class'));
    assert.doesNotMatch(aboutHtml, /Square_logo_transparent/, 'the old square logo is gone from the page');
  },

  'content is visible without JavaScript'() {
    assert.equal(about.querySelectorAll('.reveal, .hero-enter, .hero-rise').length, 0);
  },

  'same-page fragment links resolve, and Standards points at the homepage'() {
    for (const a of about.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      assert.ok(id && about.getElementById(id), `#${id} must exist on the About page`);
    }
    assert.equal(about.querySelectorAll('a[href="#standards"]').length, 0);
    assert.ok(about.querySelectorAll('a[href="/#standards"]').length >= 2);
    assert.ok(home.getElementById('standards'), 'the homepage still has the section the link targets');
  },

  'the shutter is a button and the lettering a sibling home link'() {
    const { document, shutter, link } = load();
    assert.equal(document.querySelectorAll('#main-logo').length, 1);
    assert.equal(shutter.tagName, 'BUTTON');
    assert.equal(link.getAttribute('href'), '/');
    assert.equal(shutter.nextElementSibling, link);
    assert.equal(link.querySelector('img').getAttribute('alt'), HOME_NAME);
    assert.equal(shutter.querySelector('img').getAttribute('alt'), '');
  },

  'the shutter handler never cancels the lettering home link'() {
    const t = load();
    assert.equal(t.click(t.link), false, 'keyboard or pointer activation of the link');
    assert.equal(t.click(t.link.querySelector('img')), false, 'a tap on the letters');
    assert.equal(t.click(t.link, { ctrlKey: true }), false, 'Ctrl-click');
    assert.equal(t.click(t.link, { metaKey: true }), false, 'Cmd-click');
    t.activate(4);
    assert.equal(t.click(t.link.querySelector('img')), false, 'not even in the middle of a run of shutter activations');
    for (let i = 0; i < 8; i++) t.click(t.link.querySelector('img'));
    assert.equal(t.location.href, 'https://restoring-democracy.org/about/', 'the script leaves the link to the browser');
  },

  'exactly the fifth quick shutter activation opens the vault'() {
    const t = load();
    t.activate(4);
    assert.equal(t.location.href, 'https://restoring-democracy.org/about/', 'four is not enough');
    t.activate(1);
    assert.equal(t.location.href, '/vault.html');
  },

  'activations spread over more than a second never open the vault'() {
    const t = load();
    for (let i = 0; i < 3; i++) { t.activate(4); t.pause(); }
    assert.equal(t.location.href, 'https://restoring-democracy.org/about/');
  },

  'the hamburger opens and closes the mobile menu'() {
    const t = load();
    const toggle = t.document.getElementById('mobile-toggle');
    const menu = t.document.getElementById('mobile-menu');
    assert.equal(toggle.getAttribute('aria-controls'), 'mobile-menu');
    assert.ok(!menu.classList.contains('open'));
    t.click(toggle);
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    t.click(toggle);
    assert.ok(!menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    t.click(toggle);
    t.click(menu.querySelector('a'));
    assert.ok(!menu.classList.contains('open'), 'choosing a destination closes the menu');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  },

  'the header has two share controls and the page one status region'() {
    const controls = about.querySelectorAll('[data-action="shareThisPage"]');
    assert.equal(controls.length, 2);
    for (const el of controls) {
      assert.equal(el.tagName, 'BUTTON');
      assert.ok(el.closest('nav.nav-bar'));
      assert.ok((el.getAttribute('aria-label') || el.textContent).trim());
    }
    assert.equal(about.querySelectorAll('#share-about').length, 0, 'the hero share button is gone');
    const status = about.querySelectorAll('#share-status');
    assert.equal(status.length, 1);
    assert.equal(status[0].getAttribute('role'), 'status');
    assert.equal(status[0].getAttribute('aria-live'), 'polite');
    assert.equal(status[0].textContent, '', 'empty until there is something to say');
    assert.equal(about.querySelectorAll('#back-to-top').length, 1, 'one back-to-top control');
  },

  async 'share uses the native share sheet when there is one'() {
    const shared = [];
    const t = load({ share: async data => { shared.push({ ...data }); } });
    assert.equal(typeof t.context.shareThisPage, 'function', 'about-v2.js defines the action as a global');
    await t.context.shareThisPage();
    assert.deepEqual(shared, [{
      title: "About | Restoring Democracy's Promise",
      text: "About Restoring Democracy's Promise",
      url: 'https://restoring-democracy.org/about/',
    }]);
    assert.equal(t.status(), 'Shared successfully.');
    t.pause();
    assert.equal(t.status(), '', 'the message clears itself');
  },

  async 'dismissing the share sheet says nothing and copies nothing'() {
    const copied = [];
    const abort = Object.assign(new Error('dismissed'), { name: 'AbortError' });
    const t = load({ share: async () => { throw abort; }, clipboard: async url => { copied.push(url); } });
    await t.context.shareThisPage();
    assert.equal(t.status(), '');
    assert.deepEqual(copied, []);
  },

  async 'share falls back to the clipboard'() {
    for (const share of [undefined, async () => { throw new Error('not allowed'); }]) {
      const copied = [];
      const t = load({ share, clipboard: async url => { copied.push(url); } });
      await t.context.shareThisPage();
      assert.deepEqual(copied, ['https://restoring-democracy.org/about/']);
      assert.equal(t.status(), 'Link copied to clipboard.');
    }
  },

  async 'share reports when neither route works'() {
    for (const clipboard of [undefined, async () => { throw new Error('denied'); }]) {
      const t = load({ clipboard });
      await t.context.shareThisPage();
      assert.equal(t.status(), 'Unable to share right now. You can copy the URL from your browser bar.');
    }
  },

  'the page loads only the versioned script, never the legacy path'() {
    assert.equal(about.querySelectorAll(`script[src="${PAGE_SCRIPT}"]`).length, 1);
    assert.equal(about.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.ok(!aboutHtml.includes(`${LEGACY_SCRIPT}"`), 'no reference to the legacy path anywhere in the page');
    assert.doesNotMatch(PAGE_SCRIPT, /\?/, 'versioned by filename: no reliance on query strings reaching the cache key');
  },

  'the previous script is still served, unchanged, at its old path'() {
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256,
      `${LEGACY_SCRIPT} is frozen for cached copies of the previous About page; put new behaviour in a new versioned file`);
    assert.notEqual(legacyJs, aboutJs);
  },

  'why the paths differ: the previous script has no share action for the new header'() {
    // Had the new page kept the old path, a cached copy of the previous
    // script would run against it: everything else works, but the two header
    // share controls find no shareThisPage() to call.
    const t = load({ code: legacyJs });
    assert.equal(typeof t.context.shareThisPage, 'undefined');
    assert.equal(t.document.getElementById('share-about'), null, 'and the button that script binds is not on the new page');
  },

  async 'a cached copy of the previous About page still works with the script it loads'() {
    const copied = [];
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs, clipboard: async url => { copied.push(url); } });
    // Its share button is in the hero and is bound by the legacy script.
    t.click(t.document.getElementById('share-about'));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(copied, ['https://restoring-democracy.org/about/']);
    assert.equal(t.status(), 'Link copied to clipboard.');
    // Native share, as that page always did it.
    const shared = [];
    const n = load({ page: PREVIOUS_PAGE, code: legacyJs, share: async data => { shared.push(data.url); } });
    n.click(n.document.getElementById('share-about'));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(shared, ['https://restoring-democracy.org/about/']);
    assert.equal(n.status(), 'Shared successfully.');
    // Menu and shortcut: there the shutter image sits inside the link.
    const toggle = t.document.getElementById('mobile-toggle');
    t.click(toggle);
    assert.ok(t.document.getElementById('mobile-menu').classList.contains('open'));
    assert.equal(t.click(t.link.querySelector('span')), false, 'the RDP text still navigates');
    t.pause();
    t.activate(5);
    assert.equal(t.location.href, '/vault.html');
  },

  'the page loads the counter once and neither script reports anything to it'() {
    const tags = [...aboutHtml.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]);
    const counters = tags.filter(tag => /goatcounter|gc\.zgo\.at/i.test(tag));
    assert.equal(counters.length, 1);
    assert.match(counters[0], /data-goatcounter="https:\/\/restoring-democracy\.goatcounter\.com\/count"/);
    assert.doesNotMatch(aboutJs, /goatcounter/i, 'no tracking was added to the About page script');
    assert.doesNotMatch(legacyJs, /goatcounter/i);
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
