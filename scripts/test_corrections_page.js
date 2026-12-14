// Regression tests for the Corrections & Updates page: its header, reading
// surface, policy structure, the approved wording, the protected corrections
// log, and its scripts.
//
// /corrections/ carries the Privacy Policy's header and the Team page's
// footer: the same markup, and the same rules in its own inline <style>
// (the stylesheet is cached separately from the HTML, so the page ships
// what it needs). These tests compare the committed corrections/index.html
// with the committed privacy-policy/index.html and team/index.html, and run
// the real /assets/js/pages/corrections-v3.js against the page:
//   1. The header markup is the Privacy Policy's, control for control, and
//      the footer is Team's.
//   2. Every rule the page shares with the Privacy Policy is identical.
//   3. The title, canonical, social metadata and structured data (including
//      correctionsPolicy) are intact.
//   4. The masthead shows the effective date and the policy revision date;
//      the log keeps its own October 28, 2026 date.
//   5. All ten sections keep their ids, in order, under title-case headings,
//      and the table of contents links to each of them.
//   6. The approved wording is present, and the commitments the policy must
//      keep are still there.
//   7. The corrections log: the same three entries as before, word for word,
//      with the same links, all visible without JavaScript.
//   8. Contact details are exact, and sensitive matters go to Signal.
//   9. The whole wordmark is one link to the homepage; no vault shortcut.
//  10. Scripts: actions.js, the versioned page script and GoatCounter only.
//  11. The mobile menu, canonical-only sharing and mixed caches.
//  12. The Markdown companion carries the whole log and no interface text.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:corrections
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('corrections', 'index.html');
const privacyHtml = read('privacy-policy', 'index.html');
const teamHtml = read('team', 'index.html');
const markdown = read('corrections', 'index.md');
const PAGE_URL = 'https://restoring-democracy.org/corrections/';
const PAGE_TITLE = "Corrections & Updates | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/corrections-v3.js';
const pageJs = read('assets', 'js', 'pages', 'corrections-v3.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/corrections-v2.js';
const PREV_SHA256 = '6b898b404285257359145139198bc724b75ebbfb0e1c6c5c2be96cd819d5a98c';
const prevJs = read('assets', 'js', 'pages', 'corrections-v2.js');
// The previous page's script, frozen: cached copies of the previous page
// still load it from this path. Change it only by adding a new versioned file.
const LEGACY_SCRIPT = '/assets/js/pages/corrections.js';
const LEGACY_SHA256 = '8cc0a53fecd3ef26b8ac2f1897b3172a5d5e1d199038c4bf049c43c6466e7ba1';
const legacyJs = read('assets', 'js', 'pages', 'corrections.js');
const actionsJs = read('assets', 'js', 'actions.js');

const SIGNAL_USERNAME = 'restoredemocracy.01';
const COMPLIANCE = 'compliance@restoring-democracy.org';
const DESCRIPTION = 'How Restoring Democracy’s Promise corrects factual errors, clarifies reporting, documents data revisions, and maintains a public corrections log.';
const SECTIONS = [
  ['purpose', 'Purpose'],
  ['definitions', 'Corrections, Clarifications, and Updates'],
  ['how-to-report', 'How to Report an Error'],
  ['our-process', 'What Happens After You Contact Us'],
  ['where-posted', 'Where Corrections Appear'],
  ['data', 'Data, Charts, Graphics, and Code'],
  ['social', 'Social Media and Syndication'],
  ['takedowns', 'Unpublishing and Takedown Requests'],
  ['log', 'Corrections Log'],
  ['contact', 'Contact'],
];
// The corrections log is a historical record: these are the entries as
// published before this redesign, newest first, as whitespace-collapsed text
// (SHA-256) and link destinations. Adding a verified correction means adding
// an entry here; existing entries never change.
const LOG = [
  ['log-2026-10-27-bird', 'Oct. 27, 2026 — Correction, clarification and update.', 'a87195dde6a254170710439be1f2166f5ca80e45f8720fed6d3525322c672e03',
    ['https://investigations.restoring-democracy.org/p/bird-thanked-iowa-the-money-came', '/infographics/bird-raga-money-trail/']],
  ['log-2026-10-26-bird', 'Oct. 26, 2026 — Correction and update.', '572bf392cf847c8ca90264ba1e98073c9b39c4b297afcfea1a472043b7a276be',
    ['https://investigations.restoring-democracy.org/p/bird-thanked-iowa-the-money-came']],
  ['log-2026-09-04-save', 'Sept. 4, 2026 — Correction.', '693a03f13a5110d992003368c585caac2ca617b65bedc11c30c6009ca3017a8f',
    ['https://investigations.restoring-democracy.org/p/save-the-benefits-database-now-monitoring']],
];

// The Corrections page as it was before: the square logo and "RDP" text
// inside the home link, and a menu that is not inert. It loads the legacy
// script path.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><head><link rel="canonical" href="${PAGE_URL}"></head><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="Restoring Democracy's Promise home"><span>RDP</span></a>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/about/">About</a></div></nav></body></html>`;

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
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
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

// ── Running the page script ─────────────────────────────────────────────────
function load({ page = pageHtml, code = pageJs, share, clipboard, href = PAGE_URL, selection = true } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const location = { href };
  const prompts = [];
  const selected = [];
  const window = { addEventListener() {}, scrollY: 0, scrollTo() {}, location, prompt: (...args) => { prompts.push(args); } };
  if (selection) {
    window.getSelection = () => ({ removeAllRanges() {}, addRange(range) { selected.push(range.node); } });
    document.createRange = () => ({ selectNodeContents(node) { this.node = node; } });
  } else {
    document.createRange = undefined;
  }
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) {
    navigator.clipboard = {
      writeText: clipboard,
      readText: async () => { throw new Error('the page must never read the clipboard'); },
    };
  }
  const state = { focused: null };
  const toggle = document.getElementById('mobile-toggle');
  toggle.focus = () => { state.focused = toggle; };
  const context = { window, document, navigator, setTimeout: fn => timers.push(fn), clearTimeout() {} };
  vm.runInNewContext(code, context);
  const click = (el, init = {}) => {
    const ev = new Event('click', { bubbles: true, cancelable: true });
    Object.assign(ev, init);
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  const key = name => {
    const ev = new Event('keydown', { bubbles: true, cancelable: true });
    ev.key = name;
    document.dispatchEvent(ev);
  };
  const menu = document.getElementById('mobile-menu');
  const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  return {
    document, location, click, key, context, state, prompts, toggle, menu, selected, settle,
    link: document.querySelector('nav a[href="/"]'),
    status: () => document.getElementById('share-status').textContent,
    menuState: () => ({
      open: menu.classList.contains('open'),
      inert: menu.inert === undefined ? menu.hasAttribute('inert') : Boolean(menu.inert),
      hidden: menu.getAttribute('aria-hidden'),
      expanded: toggle.getAttribute('aria-expanded'),
    }),
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const page = parseHTML(pageHtml).document;
const privacy = parseHTML(privacyHtml).document;
const team = parseHTML(teamHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const sectionText = id => text(page.getElementById(id).closest('section'));
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to']);
const logItems = () => [...page.querySelectorAll('#log ~ ul.policy-log > li')];

// DOM nodes are compared with === inside assert.ok: a failed assert.equal on
// two nodes tries to print the whole document and exhausts memory instead of
// reporting the case.
const tests = {
  'the previous script generation is frozen and never loaded by this page'() {
    assert.equal(page.querySelectorAll(`script[src="${PREV_SCRIPT}"]`).length, 0);
    assert.ok(!pageHtml.includes(`${PREV_SCRIPT}"`), 'no reference to the previous script anywhere in the page');
    assert.equal(crypto.createHash('sha256').update(prevJs).digest('hex'), PREV_SHA256,
      `${PREV_SCRIPT} is frozen for cached copies of the previous page; put new behaviour in a new versioned file`);
    assert.notEqual(prevJs, pageJs);
  },
  'the header markup is the Privacy Policy header, control for control'() {
    const mine = page.querySelector('nav.nav-bar');
    assert.equal(mine.querySelectorAll('[aria-current]').length, 0, 'Corrections is not a header item');
    assert.deepEqual(shape(mine), shape(privacy.querySelector('nav.nav-bar')));
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(privacy), 'the spacer under the fixed header');
    const skip = doc => shape(doc.querySelector('a.skip-link'));
    assert.deepEqual(skip(page), skip(privacy), 'the same skip link');
    assert.ok(page.getElementById('main-content'), 'the skip link has a target');
  },

  'the footer is the shared publication footer, with this page marked current'() {
    // Content, order and contact details are checked by scripts/test_footer.js.
    assert.equal(require('./build_footer.js').applyFooter(pageHtml, '/corrections/'), pageHtml, 'generated by npm run build:footer');
    const current = page.querySelectorAll('footer [aria-current="page"]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute('href'), '/corrections/');
  },

  'every rule shared with the Privacy Policy is identical, and every page class has a rule'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(privacyHtml);
    const shared = [...mine.keys()].filter(key => theirs.has(key));
    assert.ok(shared.length >= 60, `expected the Privacy Policy's rules, found ${shared.length}`);
    for (const key of shared) assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from the Privacy Policy`);
    // Only the Privacy Policy's at-a-glance summary list is left behind.
    assert.deepEqual([...theirs.keys()].filter(key => !mine.has(key)), ['|.policy-summary', '|.policy-summary > div', '|.policy-summary dt', '|.policy-body .policy-summary dd']);
    assert.ok(![...mine.keys()].some(key => !key.startsWith('@media print|') && /\.nav-bar|\.h-16/.test(key)), 'the header is not restyled');
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    for (const name of [...used].filter(c => /^(policy|footer|site|share|log)-/.test(c) && !['footer-tooltip', 'site-brand'].includes(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
    assert.doesNotMatch(pageHtml, /text-transform:\s*capitalize/, 'capitalization is in the HTML, not CSS');
    // The shared header keeps its gold hover states; the page itself has none.
    const own = pageHtml.slice(pageHtml.indexOf('<header class="'), pageHtml.indexOf('</main>'));
    assert.doesNotMatch(own, /gradient|brand-gold|brand-orange|#d4af37/i, 'no gradients, gold or orange in the masthead or body');
  },

  'the title, canonical, social metadata and structured data are intact'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.ok(pageHtml.includes('<title>Corrections &amp; Updates | Restoring Democracy\'s Promise</title>'));
    assert.equal(text(page.querySelector('title')), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      assert.equal(meta(sel), DESCRIPTION, sel);
    }
    assert.doesNotMatch(pageHtml, /stealth edits/i, 'the old slogan is gone from the metadata too');
    assert.equal(page.querySelector('link[rel="alternate"][type="text/markdown"]').getAttribute('href'), '/corrections/index.md');
    const data = [...page.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
    const org = data.find(d => d['@type'] === 'NewsMediaOrganization');
    assert.ok(org, 'the NewsMediaOrganization classification stays');
    assert.equal(org['@id'], 'https://restoring-democracy.org/#organization');
    assert.equal(org.correctionsPolicy, PAGE_URL);
    assert.ok(data.some(d => d['@type'] === 'WebSite'));
  },

  'the masthead is text only, with the effective and policy revision dates'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button, a').length, 0);
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(text(h1), 'Corrections & Updates');
    assert.equal(h1.getAttribute('class'), privacy.querySelector('header.home-masthead h1').getAttribute('class'));
    const paras = [...masthead.querySelectorAll('p')];
    assert.equal(text(paras[0]), 'How we correct errors, clarify reporting, and document significant revisions.');
    assert.equal(text(paras[1]), 'Effective Date: February 10, 2026 · Policy Updated: December 13, 2026');
    assert.deepEqual([...paras[1].querySelectorAll('time')].map(t => t.getAttribute('datetime')), ['2026-02-10', '2026-12-13']);
    assert.equal(paras[1].getAttribute('class'), 'policy-dates');
    assert.doesNotMatch(text(masthead), /October 28|Last Updated/, 'the log date is not presented as the policy date');
  },

  'the log keeps its own October 28, 2026 date and its inventory caveat'() {
    const note = page.querySelector('#log ~ .policy-log-note');
    assert.equal(text(note), 'Log updated: October 28, 2026. This log lists corrections confirmed from published correction notices and corrected exhibits. It is not yet a complete inventory of earlier corrections.');
    assert.equal(note.querySelector('time').getAttribute('datetime'), '2026-10-28');
  },

  'all ten sections keep their ids, order and title-case headings'() {
    const h2s = [...main.querySelectorAll('section.policy-section > h2')];
    assert.deepEqual(h2s.map(h => [h.id, text(h)]), SECTIONS.map(([id, title], i) => [id, `${i + 1}. ${title}`]));
    for (const h of h2s) assert.ok(h.closest('section').getAttribute('aria-labelledby') === h.id);
  },

  'the table of contents matches the headings and every link resolves'() {
    const toc = main.querySelector('nav.policy-toc');
    assert.equal(text(toc.querySelector('h2')), 'Table of Contents');
    const links = [...toc.querySelectorAll('ol > li > a')];
    assert.deepEqual(links.map(a => [a.getAttribute('href'), text(a)]), SECTIONS.map(([id, title]) => [`#${id}`, title]));
    assert.ok(main.querySelector('details') === null, 'nothing is hidden in an accordion');
    for (const a of page.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      assert.ok(page.getElementById(id), `#${id} resolves`);
    }
    assert.match(pageHtml, /\.policy-body \[id\] \{ scroll-margin-top: 1\.25rem; \}/, 'anchored headings clear the fixed header');
  },

  'headings are in title case and nest without skipping a level'() {
    const headings = [...page.querySelectorAll('header.home-masthead h1, main h2, main h3, main h4, main h5, main h6')];
    let last = 0;
    for (const h of headings) {
      const level = Number(h.tagName[1]);
      assert.ok(level <= last + 1, `${text(h)} skips a level`);
      last = level;
      text(h).replace(/^[\d.]+\s+/, '').split(/\s+/).forEach((word, i) => {
        const bare = word.replace(/^[("]+|[)",.:]+$/g, '');
        if (!/^[a-z]/.test(bare)) return;
        assert.ok(i > 0 && SMALL_WORDS.has(bare), `"${text(h)}": "${word}" should be capitalized`);
      });
    }
  },

  'the opening commitment and its two links read as approved'() {
    const callout = main.querySelector('section.policy-callout');
    assert.ok(callout === main.querySelector('section'), 'the callout comes first');
    assert.equal(text(callout.querySelector('h2')), 'Our Commitment to Accuracy');
    assert.equal(text(callout.querySelector('p')), 'When we make a factual error, we correct it promptly and explain what changed. When new evidence materially affects our reporting, we update the record and identify the revision. These standards apply equally to our articles, datasets, visualizations, and interactive exhibits.');
    const links = [...callout.querySelectorAll('.policy-actions a')];
    assert.deepEqual(links.map(a => [text(a), a.getAttribute('href')]), [['Report an Error →', '#how-to-report'], ['View the Corrections Log →', '#log']]);
    for (const a of links) assert.equal(a.querySelector('span').getAttribute('aria-hidden'), 'true', 'the arrow is not read aloud');
    assert.doesNotMatch(pageHtml, /Stealth Edits\.|Quiet Rewrites|transparency isn’t a vibe|plain labels|hide behind euphemisms|credibility emergency/);
  },

  'Section 2 names the four kinds of change, the three labels told apart by more than colour'() {
    const section = page.getElementById('definitions').closest('section');
    const h3s = [...section.querySelectorAll('h3')];
    assert.deepEqual(h3s.map(text), ['Correction', 'Clarification', 'Update', 'Minor Editorial Changes']);
    assert.deepEqual(h3s.slice(0, 3).map(h => h.getAttribute('class')), ['policy-label policy-label-correction', 'policy-label policy-label-clarification', 'policy-label policy-label-update']);
    const rules = inlineRules(pageHtml);
    const look = name => rules.get(`|.policy-label-${name}`);
    assert.ok(look('correction') && look('clarification') && look('update'));
    assert.equal(new Set([look('correction'), look('clarification'), look('update')]).size, 3, 'each label looks different');
    const s = sectionText('definitions');
    assert.ok(s.includes('A correction is labeled Correction and states what was wrong and what is correct.'));
    assert.ok(s.includes('A clarification explains the intended meaning without changing the underlying facts.'));
    assert.ok(s.includes('An update adds context or new facts and includes a timestamp.'));
    assert.ok(s.includes('If a change affects meaning, it gets an editor’s note.'));
  },

  'the approved Purpose and Data wording, and the commitments the policy must keep'() {
    assert.equal(sectionText('purpose'), '1. Purpose Restoring Democracy’s Promise (RDP) publishes investigative journalism grounded in evidence and public accountability. When we identify an error, we correct the record as promptly and clearly as possible.');
    const data = sectionText('data');
    assert.ok(data.includes('Our reporting includes datasets, document collections, charts, maps, code, and interactive exhibits. We apply the same standards of accuracy and correction to these materials as we do to our written reporting.'));
    assert.ok(data.includes('Revision history:') && !/Versioning mindset/.test(data));
    for (const phrase of [
      'typically within a few business days',
      'We review the claim against primary documentation wherever possible.',
      'If an error is confirmed, we correct it with a clear note and timestamp. If we disagree, we will explain why.',
      'When appropriate, we describe how the error occurred and what we changed to prevent repeats.',
      'anonymous requests are accepted, but harder to verify',
      'Corrections and substantial updates appear on the story page',
      'we may publish a correction in a subsequent newsletter issue',
      'If a dataset changes materially, we will describe what changed (sources, filters, deduplication, definitions, fields, or methodology).',
      'If a correction changes a conclusion, we will say so directly.',
      'we may contact the downstream publisher where feasible',
      'We do not remove published work simply because someone dislikes accurate reporting.',
      'credible risk of imminent physical harm, court orders we cannot legally challenge, demonstrably false material that cannot be responsibly corrected, or serious legal or ethical failures that require retraction',
      'we aim to leave a transparent record',
    ]) assert.ok(text(main).includes(phrase), phrase);
  },

  'the corrections log: the same three entries, word for word, with the same links'() {
    const items = logItems();
    assert.equal(items.length, LOG.length);
    items.forEach((li, i) => {
      const [id, head, hash, links] = LOG[i];
      assert.equal(li.id, id);
      assert.equal(text(li.querySelector('.log-head strong')), head, 'a clear date and classification');
      assert.equal(crypto.createHash('sha256').update(text(li)).digest('hex'), hash, `${id}: the entry's text has changed`);
      assert.deepEqual([...li.querySelectorAll('a')].map(a => a.getAttribute('href')), links);
    });
    const log = page.querySelector('ul.policy-log');
    assert.ok(log.closest('details') === null && !log.closest('[hidden]') && !log.closest('[aria-hidden]'), 'visible without JavaScript');
    const logRule = inlineRules(pageHtml).get('|.policy-body ul.policy-log');
    assert.match(logRule, /list-style: none;.*padding: 0;/, 'no bullets or indent: entries use the full column');
    assert.doesNotMatch(logRule, /display: none|max-height|overflow: hidden/);
  },

  'contact details are exact, and sensitive matters go to Signal'() {
    const section = page.getElementById('contact').closest('section');
    assert.ok(section.querySelector(`a[href="mailto:${COMPLIANCE}"]`) && text(section.querySelector(`a[href="mailto:${COMPLIANCE}"]`)) === COMPLIANCE);
    assert.equal(section.querySelector('a[href^="tel:"]'), null, 'the general telephone number was retired in December 2026');
    assert.ok(sectionText('contact').includes(`Signal: ${SIGNAL_USERNAME}`));
    assert.ok(sectionText('how-to-report').includes(`Signal: ${SIGNAL_USERNAME}`));
    const note = section.querySelector('.policy-note');
    assert.equal(text(note), 'For sensitive information, use Signal. See our Secure Tips page for guidance on contacting us and protecting your identity.');
    assert.equal(note.querySelector('a').getAttribute('href'), '/secure-tips/');
    assert.doesNotMatch(text(main), /encrypted email|end-to-end encrypted email|passmail/i);
    assert.ok(text(main).match(/restoredemocracy\.\d+/g).every(u => u === SIGNAL_USERNAME));
  },

  'the whole wordmark is one home link, and the vault shortcut is not on this page'() {
    const links = page.querySelectorAll('nav.nav-bar a.site-brand');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute('href'), '/');
    assert.equal(page.querySelectorAll('nav.nav-bar .home-brand-shutter').length, 0);
    const t = load();
    const img = t.link.querySelector('img');
    for (let i = 0; i < 6; i++) assert.equal(t.click(img), false, 'quick repeated taps stay plain link activations');
    assert.equal(t.click(t.link, { metaKey: true }), false);
    assert.equal(t.location.href, PAGE_URL);
    assert.doesNotMatch(pageJs, /vault|main-logo/);
    assert.doesNotMatch(pageHtml, /vault\.html|id="main-logo"/);
  },

  'scripts: actions.js, the versioned page script and GoatCounter, nothing else'() {
    const srcs = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT, 'https://gc.zgo.at/count.js']);
    const gc = page.querySelector('script[src="https://gc.zgo.at/count.js"]');
    assert.equal(gc.getAttribute('data-goatcounter'), 'https://restoring-democracy.goatcounter.com/count');
    assert.ok(gc.hasAttribute('async'));
    assert.equal(page.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.doesNotMatch(pageHtml, /\son[a-z]+\s*=/i, 'no inline event handlers');
    assert.match(actionsJs, /shareThisPage:\s*function/);
    for (const el of page.querySelectorAll('link[href], img[src], source[srcset]')) {
      const url = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('srcset');
      if (/canonical|alternate/.test(el.getAttribute('rel') || '')) continue;
      assert.ok(url.startsWith('/'), `${url} is same-origin`);
    }
    assert.equal(page.querySelectorAll('form, iframe').length, 0);
    assert.doesNotMatch(pageJs, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|readText/);
    assert.equal(page.querySelectorAll('.back-to-top').length, 1, 'one back-to-top control');
  },

  'the mobile menu opens, closes, closes on Escape, and is inert while closed'() {
    const t = load();
    assert.deepEqual(t.menuState(), CLOSED);
    t.click(t.toggle);
    assert.deepEqual(t.menuState(), OPEN);
    t.click(t.toggle);
    assert.deepEqual(t.menuState(), CLOSED);
    t.click(t.toggle);
    t.key('Escape');
    assert.deepEqual(t.menuState(), CLOSED);
    assert.ok(t.state.focused === t.toggle, 'focus returns to the toggle');
    t.click(t.toggle);
    t.click(t.menu.querySelector('a'));
    assert.deepEqual(t.menuState(), CLOSED, 'following a menu link closes it');
  },

  async 'sharing passes on the canonical address only'() {
    const shared = [];
    let t = load({ href: `${PAGE_URL}?ref=x#log`, share: async data => { shared.push(data); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(JSON.parse(JSON.stringify(shared)), [{ title: PAGE_TITLE, url: PAGE_URL }]);
    assert.equal(t.status(), 'Shared successfully.');

    const copied = [];
    t = load({ href: `${PAGE_URL}#contact`, clipboard: async url => { copied.push(url); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');

    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    t = load({ share: async () => { throw abort; }, clipboard: async () => { throw new Error('should not copy after a cancel'); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), '', 'a cancelled share says nothing');

    t = load({ href: `${PAGE_URL}?utm=1#log` });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), `Sharing is not available here. Copy this link: ${PAGE_URL}`);
    assert.equal(t.selected.length, 1);
    assert.equal(t.prompts.length, 0);
  },

  'mixed caches: versioned script for this page, the previous script frozen'() {
    assert.equal(page.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.doesNotMatch(pageHtml, /corrections(-v2)?\.js\?/, 'no query-string cache busting');
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256);
  },

  'a cached copy of the previous page still works with the script it loads'() {
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs });
    t.click(t.toggle);
    assert.equal(t.toggle.getAttribute('aria-expanded'), 'true');
    t.click(t.menu.querySelector('a'));
    assert.equal(t.menu.classList.contains('open'), false);
  },

  'the Markdown companion carries the whole log and no interface text'() {
    assert.match(read('scripts', 'build_markdown.js'), /'\/corrections\/'\) body\.querySelector\('\.skip-link'\)/);
    assert.ok(markdown.startsWith('---\ntitle: "Corrections & Updates | Restoring Democracy\'s Promise"'));
    for (const [, head, , links] of LOG) {
      assert.ok(markdown.includes(`**${head}**`), head);
      for (const href of links) assert.ok(markdown.includes(href.startsWith('/') ? `https://restoring-democracy.org${href}` : href), href);
    }
    assert.ok(markdown.includes('It is not yet a complete inventory of earlier corrections.'));
    assert.ok(markdown.includes('For sensitive information, use Signal.'));
    assert.ok(markdown.includes(`description: "${DESCRIPTION}"`));
    assert.ok(markdown.includes('Policy Updated: December 13, 2026'));
    assert.doesNotMatch(markdown, /Skip to main content|Share this page|Back to top|Browse Investigations|Subscribe/i);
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
