// Regression tests for the back-to-top control on the nine administrative
// pages that carry it (Key Investigations has the same control and is covered
// by test_journalism_page.js, whose behaviour this file uses as the reference).
//
// For every page:
//   1. The H1 is the focus target: id="page-title", tabindex="-1", inside the
//      masthead, with its classes unchanged.
//   2. The button is inert in the HTML, and otherwise the same button as on
//      Key Investigations (appearance and position come from the shared
//      stylesheet and the page's own two colour rules, which are compared too).
//   3. The page's inline CSS has the keyboard-only focus ring for the title
//      and the reduced-motion overrides, identical to Key Investigations.
//   4. The page loads a new versioned script, not the previous path (a page
//      created after this change, such as Contribute & Collaborate, has no
//      previous path), and the back-to-top block in that script is the reference block, character for
//      character.
//   5. Run for real (linkedom + node:vm, no network): inert while hidden, shown
//      and operable past 600px, hidden and inert again at 600px, correct on a
//      page that opens already scrolled, focus moves to the title with
//      preventScroll before scrolling, smooth scrolling normally and an
//      immediate jump for reduced motion.
//   6. New script with markup from before this change (no id, no inert): the
//      control still scrolls to the top and nothing throws.
//   7. Analytics stay as they were: GoatCounter on the ordinary pages, none on
//      Secure Tips, Security Policy and Contribute & Collaborate, and no
//      script adds a request, storage
//      or tracking.
//
// Run: npm run test:back-to-top
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

const PAGES = [
  { dir: 'about', script: 'about-v4.js', previous: 'about-v3.js', analytics: true },
  { dir: 'team', script: 'team-v4.js', previous: 'team-v3.js', analytics: true },
  { dir: 'analytics', script: 'analytics-v3.js', previous: 'analytics-v2.js', analytics: true },
  { dir: 'secure-tips', script: 'secure-tips-v3.js', previous: 'secure-tips-v2.js', analytics: false },
  { dir: 'privacy-policy', script: 'privacy-policy-v3.js', previous: 'privacy-policy-v2.js', analytics: true },
  { dir: 'corrections', script: 'corrections-v3.js', previous: 'corrections-v2.js', analytics: true },
  { dir: 'ai-use', script: 'ai-use-v3.js', previous: 'ai-use-v2.js', analytics: true },
  { dir: 'security-policy', script: 'security-policy-v3.js', previous: 'security-policy-v2.js', analytics: false },
  // Created with the shared control already in place: no earlier script.
  { dir: 'contribute', script: 'contribute.js', previous: null, analytics: false },
];
const REFERENCE_HTML = read('journalism', 'index.html');
const REFERENCE_JS = read('assets', 'js', 'pages', 'journalism-v2.js');
const BLOCK = /\/\* Back to top appears[\s\S]*?btt\.addEventListener\('click'[\s\S]*?\n    \}\);\n/;
const squash = s => s.replace(/\s+/g, ' ').trim();

function shape(node) {
  if (node.nodeType === 3) { const t = node.textContent.replace(/\s+/g, ' ').trim(); return t ? { text: t } : null; }
  if (node.nodeType !== 1) return null;
  const attrs = {};
  for (const { name, value } of node.attributes) attrs[name] = name === 'class' ? value.trim().split(/\s+/).sort().join(' ') : value.replace(/\s+/g, ' ').trim();
  return { tag: node.tagName.toLowerCase(), attrs: Object.fromEntries(Object.entries(attrs).sort(([a], [b]) => a.localeCompare(b))), children: [...node.childNodes].map(shape).filter(Boolean) };
}
function inlineRules(html) {
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map();
  const walk = (text, media) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open === -1) break;
      let depth = 1, close = open + 1;
      while (close < text.length && depth) { if (text[close] === '{') depth++; else if (text[close] === '}') depth--; close++; }
      const selector = squash(text.slice(i, open));
      const body = text.slice(open + 1, close - 1);
      if (selector.startsWith('@media')) walk(body, selector); else rules.set(`${media}|${selector}`, squash(body));
      i = close;
    }
  };
  walk(css, '');
  return rules;
}

const refDoc = parseHTML(REFERENCE_HTML).document;
const refRules = inlineRules(REFERENCE_HTML);
const refButton = refDoc.getElementById('back-to-top').cloneNode(true);
refButton.removeAttribute('inert');
const refBlock = REFERENCE_JS.match(BLOCK)[0];
const SHARED_RULES = [
  '|#page-title:focus', '|#page-title:focus-visible',
  '@media (prefers-reduced-motion: reduce)|html.scroll-smooth',
  '@media (prefers-reduced-motion: reduce)|.mobile-menu, .back-to-top, .share-toast',
  '|.back-to-top', '|.back-to-top:hover', '|main :focus-visible, .back-to-top:focus-visible',
];

// Run a page script against a page. Scrolls, focus calls and the order they
// happened in are recorded. Nothing here reaches the network.
function load(html, code, { scrollY = 0, reducedMotion = false } = {}) {
  const { document, Event } = parseHTML(html);
  const listeners = {};
  const calls = [];
  const window = {
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    scrollY,
    scrollTo(options) { calls.push(['scrollTo', JSON.parse(JSON.stringify(options))]); },
    location: { href: 'https://restoring-democracy.org/' },
    matchMedia: query => ({ matches: reducedMotion && query === '(prefers-reduced-motion: reduce)' }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
  };
  document.createRange = () => ({ selectNodeContents() {} });
  const title = document.getElementById('page-title') || document.querySelector('h1');
  title.focus = options => calls.push(['focus', title.id || title.tagName, JSON.parse(JSON.stringify(options))]);
  class IntersectionObserver { observe() {} unobserve() {} disconnect() {} }
  const context = { window, document, navigator: {}, setTimeout: () => 0, clearTimeout() {}, console, IntersectionObserver };
  vm.runInNewContext(code, context);
  // The script's first visibility check waits for the load event.
  (listeners.load || []).forEach(fn => fn());
  const btt = document.getElementById('back-to-top');
  return {
    btt, calls, title, document,
    scroll(y) { window.scrollY = y; (listeners.scroll || []).forEach(fn => fn()); },
    click() { const ev = new Event('click', { bubbles: true, cancelable: true }); btt.dispatchEvent(ev); },
    operable: () => btt.classList.contains('show') && !btt.hasAttribute('inert'),
    hidden: () => !btt.classList.contains('show') && btt.hasAttribute('inert'),
  };
}

const tests = {};
for (const page of PAGES) {
  const html = read(page.dir, 'index.html');
  const doc = parseHTML(html).document;
  const code = read('assets', 'js', 'pages', page.script);
  const label = `/${page.dir}/`;

  tests[`${label} the title is the focus target and the button is inert in the HTML`] = () => {
    const h1s = [...doc.querySelectorAll('h1')];
    assert.equal(h1s.length, 1, 'one H1');
    const h1 = h1s[0];
    assert.equal(h1.id, 'page-title');
    assert.equal(h1.getAttribute('tabindex'), '-1', 'focusable by script, not a tab stop');
    assert.ok(h1.closest('header.home-masthead'), 'the H1 is the masthead title');
    assert.equal(h1.getAttribute('class'), refDoc.querySelector('h1').getAttribute('class'), 'the title styling is unchanged');
    assert.equal(doc.querySelectorAll('#page-title').length, 1);
    assert.equal(doc.querySelectorAll('.back-to-top').length, 1, 'one back-to-top control');
    const btn = doc.getElementById('back-to-top').cloneNode(true);
    assert.ok(btn.hasAttribute('inert'), 'inert before any script runs');
    btn.removeAttribute('inert');
    assert.deepEqual(shape(btn), shape(refButton), 'otherwise the same button as everywhere else');
  };

  tests[`${label} the page CSS carries the focus ring and the reduced-motion overrides`] = () => {
    const mine = inlineRules(html);
    for (const key of SHARED_RULES) {
      assert.ok(mine.has(key), `${key} is on the page`);
      assert.equal(mine.get(key), refRules.get(key), `${key} matches Key Investigations`);
    }
    assert.match(mine.get('|#page-title:focus-visible'), /outline: 2px solid #E4D5B9/);
    assert.equal(mine.get('|#page-title:focus'), 'outline: none;');
    assert.equal(mine.get('@media (prefers-reduced-motion: reduce)|html.scroll-smooth'), 'scroll-behavior: auto;');
    assert.equal(doc.documentElement.getAttribute('class'), 'scroll-smooth', 'smooth scrolling is the default');
  };

  tests[`${label} loads the new versioned script, with the reference back-to-top block`] = () => {
    const srcs = [...doc.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.ok(srcs.includes(`/assets/js/pages/${page.script}`), `${page.script} is loaded`);
    assert.doesNotMatch(srcs.join(' '), /\?/, 'versioned by filename: no reliance on query strings reaching the cache key');
    if (page.previous) {
      assert.ok(!srcs.includes(`/assets/js/pages/${page.previous}`), `${page.previous} is not loaded`);
      assert.ok(!html.includes(`/assets/js/pages/${page.previous}"`), 'no reference to the previous script');
      assert.ok(fs.existsSync(path.join(root, 'assets', 'js', 'pages', page.previous)), 'the previous script is still served');
    }
    const block = code.match(BLOCK);
    assert.ok(block, 'the back-to-top block is present');
    assert.equal(block[0], refBlock, 'the block is the reference block, character for character');
    assert.ok(code.indexOf('/* Back to top appears') < code.indexOf('Share:') || !code.includes('Share:'), 'the block sits where the old handler did');
  };

  tests[`${label} the control is inert while hidden and operable past 600px`] = () => {
    const t = load(html, code);
    assert.ok(t.hidden(), 'hidden and inert at the top');
    t.scroll(600);
    assert.ok(t.hidden(), '600px is not past the threshold');
    t.scroll(601);
    assert.ok(t.operable(), 'shown and operable past 600px');
    t.scroll(5000);
    assert.ok(t.operable());
    t.scroll(600);
    assert.ok(t.hidden(), 'inert again once hidden');
    const deep = load(html, code, { scrollY: 2400 });
    assert.ok(deep.operable(), 'a page that opens already scrolled shows the control at once');
    const top = load(html, code, { scrollY: 120 });
    assert.ok(top.hidden(), 'a page opened near the top keeps it hidden');
  };

  tests[`${label} activating it moves focus to the title, without scrolling, then scrolls smoothly`] = () => {
    const t = load(html, code);
    t.scroll(4200);
    t.click();
    assert.deepEqual(t.calls, [['focus', 'page-title', { preventScroll: true }], ['scrollTo', { top: 0, behavior: 'smooth' }]],
      'focus first (so the next Tab starts at the top), without a jump, then the smooth scroll');
    t.scroll(0);
    assert.ok(t.hidden(), 'back at the top the control leaves the tab order');
  };

  tests[`${label} reduced motion scrolls straight to the top`] = () => {
    const t = load(html, code, { reducedMotion: true });
    t.scroll(4200);
    t.click();
    assert.deepEqual(t.calls.map(c => c[0]), ['focus', 'scrollTo']);
    assert.deepEqual(t.calls[1][1], { top: 0, behavior: 'auto' });
  };

  tests[`${label} a cached copy of the page before this change still works with the new script`] = () => {
    const before = html.replace(' id="page-title" tabindex="-1"', '').replace(' inert>', '>');
    assert.ok(!before.includes('id="page-title"') && !/aria-label="Back to top" inert/.test(before), 'markup as it was before this change');
    const t = load(before, code);
    t.scroll(3000);
    assert.ok(t.operable());
    t.click();
    assert.deepEqual(t.calls.map(c => c[0]), ['scrollTo'], 'no title to focus, and nothing throws');
  };

  tests[`${label} analytics are as they were, and the script adds no request or storage`] = () => {
    const counters = [...doc.querySelectorAll('script[src*="gc.zgo.at"], [data-goatcounter]')];
    if (page.analytics) {
      assert.equal(doc.querySelectorAll('script[src="https://gc.zgo.at/count.js"]').length, 1, 'GoatCounter once');
      assert.equal(doc.querySelectorAll('[data-goatcounter]').length, 1);
    } else {
      assert.equal(counters.length, 0, 'deliberately free of readership analytics');
      assert.match(html, /<meta name="referrer" content="no-referrer">/, 'the no-referrer policy is kept');
      assert.doesNotMatch(html, /goatcounter|googletagmanager|cloudflareinsights|beacon\.min\.js/i);
    }
    assert.equal(doc.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    const executable = code.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(executable, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|goatcounter|vault/i, 'no request, storage, tracking or vault shortcut in the executable code');
  };
}

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok - ${name}`); }
  catch (err) { failed++; console.error(`not ok - ${name}\n${err.stack}`); }
}
if (failed) { console.error(`${failed} failed`); process.exit(1); }
