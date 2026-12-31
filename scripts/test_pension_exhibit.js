// Regression tests for the Iowa pension exhibit (/iowa-doge-pension-privatize/)
// after it took the publication's standard header and shared footer.
// Run: npm run test:pension
//
//   1. The previous page script is frozen for cached copies of the previous
//      page, and this page loads the new generation.
//   2. The header is the Team page's header, control for control, with no
//      page marked current (the exhibit is not in the main navigation), and
//      the header rules match the Team page's.
//   3. The exhibit keeps its own colors, sections and charts, and its
//      section links are plain anchors that work without JavaScript.
//   4. The exhibit links back to its original investigation at the top, in
//      the exhibit bar, and in a closing section above the footer, and to its
//      series on Key Investigations. No link uses the retired Substack host.
//   5. No Markdown emphasis asterisks are left in the visible text.
//   6. GoatCounter loads once; the page script reports nothing to it.
//   7. The page script runs: charts, slider, bars, mobile menu, share.
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

const PAGE = 'iowa-doge-pension-privatize/index.html';
const SCRIPT = '/assets/js/pages/iowa-doge-pension-privatize-v2.js';
const PREV_SCRIPT = '/assets/js/pages/iowa-doge-pension-privatize.js';
const PREV_SHA256 = '61ce9b410a0921111d3f2082d57c4ef870555cdf4883812dbbd02fa0d37d06df';
const ARTICLE = 'https://investigations.restoring-democracy.org/p/exclusive-doge-pension-privatize';
const PAGE_URL = 'https://restoring-democracy.org/iowa-doge-pension-privatize/';

const html = read(PAGE);
const teamHtml = read('team', 'index.html');
const js = read(SCRIPT);
const prevJs = read(PREV_SCRIPT);
const page = parseHTML(html).document;
const team = parseHTML(teamHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();

// An element as tag, sorted attributes and children; text is
// whitespace-collapsed and comments are dropped.
function shape(node) {
  if (node.nodeType === 3) {
    const t = node.textContent.replace(/\s+/g, ' ').trim();
    return t ? { text: t } : null;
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

// Inline rules as "media|selector" -> declarations (one level of @media).
function inlineRules(source) {
  const css = [...source.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map();
  const squash = s => s.replace(/\s+/g, ' ').trim();
  const block = (body, media) => {
    let i = 0;
    while (i < body.length) {
      const open = body.indexOf('{', i);
      if (open === -1) break;
      let depth = 1, close = open + 1;
      while (close < body.length && depth) { if (body[close] === '{') depth++; else if (body[close] === '}') depth--; close++; }
      const selector = squash(body.slice(i, open));
      const inner = body.slice(open + 1, close - 1);
      if (selector.startsWith('@media')) block(inner, selector);
      else rules.set(`${media}|${selector}`, squash(inner));
      i = close;
    }
  };
  block(css, '');
  return rules;
}

// Runs the page script against the page, with Chart.js and the browser stubbed.
function load({ share, clipboard } = {}) {
  const { document, Event } = parseHTML(html);
  const charts = [];
  const timers = [];
  for (const canvas of document.querySelectorAll('canvas')) canvas.getContext = () => ({ canvas });
  function Chart(ctx, config) { this.ctx = ctx; this.data = config.data; this.config = config; this.updates = 0; charts.push(this); }
  Chart.prototype.update = function () { this.updates++; };
  const window = { addEventListener() {}, scrollY: 0, location: { href: PAGE_URL }, Chart };
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) navigator.clipboard = { writeText: clipboard };
  const context = { window, document, navigator, Chart, setTimeout: fn => timers.push(fn), clearTimeout() {} };
  vm.runInNewContext(js, context);
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
  return { document, window, charts, fire, status: () => document.getElementById('share-status').textContent };
}

const tests = {
  'the previous script generation is frozen and this page loads the new one'() {
    assert.equal(crypto.createHash('sha256').update(prevJs).digest('hex'), PREV_SHA256,
      `${PREV_SCRIPT} is frozen for cached copies of the previous page; put new behavior in a new versioned file`);
    assert.ok(!html.includes(`${PREV_SCRIPT}"`), 'no reference to the previous script');
    const scripts = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(scripts, ['/assets/vendor/chartjs/chart.umd.min.js', '/assets/js/actions.js', SCRIPT, 'https://gc.zgo.at/count.js']);
  },

  'the header is the Team page header, control for control, with nothing marked current'() {
    const mine = page.querySelector('nav.nav-bar').cloneNode(true);
    const theirs = team.querySelector('nav.nav-bar').cloneNode(true);
    assert.equal(mine.querySelectorAll('[aria-current]').length, 0, 'the exhibit is not in the main navigation');
    for (const el of theirs.querySelectorAll('[aria-current]')) el.removeAttribute('aria-current');
    assert.deepEqual(shape(mine), shape(theirs));
    // The header logo is one plain link home; the vault shortcut stays on the homepage.
    assert.equal(page.querySelectorAll('#main-logo, .home-brand, button.shutter').length, 0);
    assert.equal(page.querySelector('nav.nav-bar a.site-brand').getAttribute('href'), '/');
    assert.equal(shape(page.querySelector('nav.nav-bar').nextElementSibling).attrs.class, 'h-16 lg:h-[68px]');
    assert.ok(page.querySelector('a.skip-link[href="#main-content"]'));
    assert.ok(page.querySelector('main#main-content'));
    assert.equal(page.querySelectorAll('header').length, 0, 'the exhibit\'s own header is gone');
  },

  'the header rules match the Team page'() {
    const mine = inlineRules(html);
    const theirs = inlineRules(teamHtml);
    const keys = [...theirs.keys()].filter(k => /\.(site-wordmark|home-nav)\b/.test(k));
    assert.ok(keys.length >= 4, 'the Team page still defines its header rules inline');
    for (const key of keys) assert.equal(mine.get(key), theirs.get(key), key);
  },

  'the exhibit keeps its sections, charts and colors, and its section links are plain anchors'() {
    const ids = ['conflict', 'payday', 'blueprint', 'players'];
    for (const id of ids) assert.ok(page.getElementById(id), id);
    for (const id of ['financialsChart', 'compositionChart', 'marketShareSlider', 'principalGain', 'structuralBar', 'textualBar']) assert.ok(page.getElementById(id), id);
    assert.match(page.body.getAttribute('class'), /\bbg-slate-50\b/, 'the exhibit keeps its light background');
    const bar = page.querySelector('.exhibit-bar');
    const links = [...bar.querySelectorAll('nav.exhibit-nav a')];
    assert.equal(bar.querySelector('nav.exhibit-nav').getAttribute('aria-label'), 'Exhibit sections');
    assert.deepEqual(links.map(a => a.getAttribute('href')), ids.map(id => `#${id}`));
    assert.deepEqual(links.map(text), ['The Conflict', 'The Payday', 'The Blueprint', 'The Players']);
    for (const a of links) assert.ok(!a.hasAttribute('data-action'));
  },

  'the exhibit links back to its original investigation and its series'() {
    assert.doesNotMatch(html, /exposed1\.substack\.com/, 'the retired Substack host is not linked');
    const articleLinks = [...page.querySelectorAll(`a[href="${ARTICLE}"]`)];
    assert.equal(articleLinks.length, 3);
    for (const a of articleLinks) {
      assert.equal(a.getAttribute('target'), '_blank');
      assert.equal(a.getAttribute('rel'), 'noopener noreferrer');
    }
    assert.ok(page.querySelector('.exhibit-bar').contains(articleLinks[0]), 'in the exhibit bar');
    const main = page.querySelector('main');
    assert.equal(text(main.querySelector('section')).startsWith('Source Investigation'), true, 'the opening callout');
    const closing = page.getElementById('source');
    assert.equal(closing, [...main.querySelectorAll(':scope > section')].pop(), 'the closing section is last in main');
    assert.ok(closing.querySelector(`a[href="${ARTICLE}"]`));
    assert.match(text(closing), /“EXCLUSIVE: Hidden Conflict Could Hand \$42\.9M to Iowa Task Force Member’s Firm\.”/);
    assert.match(text(closing), /Data sourced from public records and the original manuscript\./);
    assert.ok(closing.querySelector('a[href="/journalism/"]'), 'the series on Key Investigations');
    assert.ok(closing.querySelector('button[data-action="shareThisPage"]'));
    // The shared footer follows, with this exhibit marked current in it.
    const footer = page.querySelector('footer.site-footer');
    assert.equal(footer.querySelector('[aria-current="page"]').getAttribute('href'), '/iowa-doge-pension-privatize/');
  },

  'no Markdown emphasis asterisks are left in the visible text'() {
    const body = page.body.cloneNode(true);
    for (const el of body.querySelectorAll('script, style')) el.remove();
    assert.doesNotMatch(body.textContent, /\*/);
    const blueprint = page.getElementById('blueprint');
    assert.deepEqual([...blueprint.querySelectorAll('p strong')].map(text), ['influenced', 'implementation']);
  },

  'GoatCounter loads once and the page script reports nothing to it'() {
    const tags = [...html.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]).filter(tag => /goatcounter|gc\.zgo\.at/i.test(tag));
    assert.equal(tags.length, 1);
    assert.match(tags[0], /data-goatcounter="https:\/\/restoring-democracy\.goatcounter\.com\/count"/);
    assert.doesNotMatch(js, /goatcounter/i);
  },

  'the page script draws the charts, follows the slider and fills the bars'() {
    const { document, charts, fire } = load();
    assert.equal(charts.length, 2);
    assert.equal(charts[0].config.type, 'bar');
    assert.equal(charts[1].config.type, 'doughnut');
    assert.equal(document.getElementById('principalGain').textContent, '$42.9 Million');
    const slider = document.getElementById('marketShareSlider');
    slider.value = '2';
    fire(slider, 'input');
    assert.equal(document.getElementById('principalGain').textContent, '$64.4 Million');
    assert.deepEqual([...charts[0].data.datasets[0].data], [143, '64.4']);
    // With no layout (every top at 0), The Blueprint counts as in view and the bars fill.
    assert.equal(document.getElementById('structuralBar').style.width, '51.4%');
    assert.equal(document.getElementById('textualBar').style.width, '4.0%');
  },

  'the mobile menu opens and closes'() {
    const { document, fire } = load();
    const toggle = document.getElementById('mobile-toggle');
    const menu = document.getElementById('mobile-menu');
    fire(toggle, 'click');
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    fire(menu.querySelector('a'), 'click');
    assert.ok(!menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  },

  async 'share uses the native sheet first, then the clipboard'() {
    let shared;
    let env = load({ share: async data => { shared = data; } });
    await env.window.shareThisPage();
    assert.equal(shared.url, PAGE_URL);
    assert.equal(env.status(), 'Shared successfully.');
    let copied;
    env = load({ clipboard: async url => { copied = url; } });
    await env.window.shareThisPage();
    assert.equal(copied, PAGE_URL);
    assert.equal(env.status(), 'Link copied to clipboard.');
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
