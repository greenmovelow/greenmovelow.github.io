// Regression tests for the Secure Tips page: its header, reading surface, the
// approved guidance, its copy and share controls, and its source-privacy rules.
//
// /secure-tips/ carries the homepage's header and the About page's reading
// surface: the same markup, and the same rules in its own inline <style> (the
// stylesheet is cached separately from the HTML, so the page ships what it
// needs). It is deliberately free of analytics and third-party requests. These
// tests compare the committed secure-tips/index.html with the committed
// index.html and about/index.html, and run the real
// /assets/js/pages/secure-tips-v3.js against the page:
//   1. The header markup matches the homepage's, control for control. The
//      only differences allowed are the wordmark (one home link), the
//      homepage-relative Standards link (/#standards), aria-current on Secure
//      Tips, and a closed mobile menu that is inert.
//   2. The header and masthead rules match the homepage's, and the footer,
//      reading-surface, share and focus rules match the About page's.
//   3. The title, canonical, social titles and structured data are intact, and
//      the visible revision date matches dateModified.
//   4. The page says what was approved: the masthead, the notice, both contact
//      methods with the exact Signal username and email address, the
//      confidentiality paragraph, both lists and the example message, under
//      title-case headings.
//   5. The whole wordmark is one link to the homepage. The five-activation
//      shortcut belongs to the homepage alone.
//   6. Source privacy: no analytics, no third-party resources, no forms, no
//      storage, no network calls from the script, a no-referrer policy, and
//      the route stays on the analytics audit's exclusion list.
//   7. The copy controls work locally, only when pressed, and never read the
//      clipboard; without JavaScript the identifiers are plain readable text.
//   8. The mobile menu: the hamburger opens and closes it, Escape closes it
//      and returns focus to the toggle, and while closed it is inert.
//   9. Sharing passes on the canonical address only.
//  10. Mixed caches: HTML and JavaScript are cached separately, so the page
//      loads its script from a versioned path (secure-tips-v3.js) and the
//      previous script stays, frozen, at its old path (secure-tips.js).
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request, sends a message or opens a mail client.
//
// Run: npm run test:tips
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('secure-tips', 'index.html');
const homeHtml = read('index.html');
const aboutHtml = read('about', 'index.html');
const PAGE_URL = 'https://restoring-democracy.org/secure-tips/';
const PAGE_TITLE = "Secure Tips | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/secure-tips-v3.js';
const pageJs = read('assets', 'js', 'pages', 'secure-tips-v3.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/secure-tips-v2.js';
const PREV_SHA256 = '6ad5213b28b435fa301d0359b747e235715fc56b52695bfc6141884d96415392';
const prevJs = read('assets', 'js', 'pages', 'secure-tips-v2.js');
// The script that shipped with the previous Secure Tips page. Frozen: browsers
// and the CDN can hold that page for hours after a deploy, and it asks for
// this path.
const LEGACY_SCRIPT = '/assets/js/pages/secure-tips.js';
const LEGACY_SHA256 = '047fe776f092aeec9d8fd95a1723357113393dfddffca481af2df018f3134232';
const legacyJs = read('assets', 'js', 'pages', 'secure-tips.js');
const actionsJs = read('assets', 'js', 'actions.js');

const SIGNAL_USERNAME = 'restoredemocracy.01';
const TIP_EMAIL = 'restoringdemocracyspromise.scoop255@passmail.net';
const WORDMARK = '/assets/rdp-wordmark-gold-header';
const REVISED = '2026-12-12';

// The Secure Tips page as it was before: the square logo and "RDP" text inside
// the home link, share controls in the header, a menu that is not inert, and
// no status line, copy controls or back-to-top control. It loads the legacy
// script path.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><head><link rel="canonical" href="${PAGE_URL}"></head><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="Restoring Democracy's Promise home"><span>RDP</span></a>
  <button data-action="shareThisPage"></button>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/secure-tips/">Secure Tips</a></div></nav>
  <div class="signal-id">${SIGNAL_USERNAME}</div></body></html>`;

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
function inlineCss(html) {
  return [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
}
function inlineRules(html) {
  const css = inlineCss(html);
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
// `clipboard` is the writeText mock. Reading the clipboard always throws and
// is counted, so a script that tried it would fail the test that checks.
function load({ page = pageHtml, code = pageJs, share, clipboard, href = PAGE_URL, selection = true } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const location = { href };
  const prompts = [];
  const selected = [];
  const reads = [];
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
      readText: async () => { reads.push('readText'); throw new Error('the page must never read the clipboard'); },
      read: async () => { reads.push('read'); throw new Error('the page must never read the clipboard'); },
    };
  }
  // linkedom has no focus management; record what the script focuses.
  const state = { focused: null };
  const toggle = document.getElementById('mobile-toggle');
  toggle.focus = () => { state.focused = toggle; };
  const context = {
    window, document, navigator,
    setTimeout: fn => timers.push(fn), clearTimeout() {},
  };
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
  // Lets the async click handlers settle.
  const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  return {
    document, location, click, key, context, state, prompts, toggle, menu, selected, reads, settle,
    link: document.querySelector('nav a[href="/"]'),
    status: (id = 'share-status') => document.getElementById(id).textContent,
    copyButton: target => document.querySelector(`button[data-copy-target="${target}"]`),
    // The menu's state as assistive technology and the keyboard meet it.
    menuState: () => ({
      open: menu.classList.contains('open'),
      inert: menu.inert === undefined ? menu.hasAttribute('inert') : Boolean(menu.inert),
      hidden: menu.getAttribute('aria-hidden'),
      expanded: toggle.getAttribute('aria-expanded'),
    }),
    // Runs pending timers, such as the delay that clears a status message.
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const page = parseHTML(pageHtml).document;
const home = parseHTML(homeHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const sectionOf = id => page.getElementById(id).closest('section');
const pairs = id => [...sectionOf(id).querySelectorAll('dl > div')].map(d => [text(d.querySelector('dt')), text(d.querySelector('dd'))]);
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'us']);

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
  'the header markup is the homepage header, control for control'() {
    const pageNav = page.querySelector('nav.nav-bar').cloneNode(true);
    const homeNav = home.querySelector('nav.nav-bar').cloneNode(true);
    // The allowed differences, removed before comparing.
    const current = pageNav.querySelectorAll('[aria-current]');
    assert.equal(current.length, 2, 'Secure Tips is marked current in the desktop nav and in the mobile menu');
    for (const el of current) {
      assert.equal(el.getAttribute('aria-current'), 'page');
      assert.equal(el.getAttribute('href'), '/secure-tips/');
      el.removeAttribute('aria-current');
    }
    const standards = homeNav.querySelectorAll('a[href="#standards"]');
    assert.equal(standards.length, 2, 'the homepage links to its own Standards section twice');
    for (const el of standards) el.setAttribute('href', '/#standards');
    // The closed mobile menu is inert here.
    const menu = pageNav.querySelector('#mobile-menu');
    assert.ok(menu.hasAttribute('inert'));
    assert.equal(menu.getAttribute('aria-hidden'), 'true');
    menu.removeAttribute('inert');
    menu.removeAttribute('aria-hidden');
    // The wordmark: one home link here, where the homepage has its two
    // controls. Each is the first item in the header row and is taken out
    // before the rest is compared; the artwork inside is the same.
    const mine = pageNav.querySelector('a.site-brand');
    const theirs = homeNav.querySelector('div.home-brand');
    const classes = el => el.getAttribute('class').split(/\s+/).filter(c => !/^(site|home)-brand$/.test(c)).sort();
    assert.deepEqual(classes(mine), classes(theirs), 'the same layout classes on the mark');
    assert.ok(mine.previousElementSibling === null, 'nothing sits before the mark here');
    assert.ok(theirs.previousElementSibling === null, 'nothing sits before the mark on the homepage');
    const source = el => shape(el.querySelector('picture source'));
    assert.deepEqual(source(mine), source(theirs), 'the same responsive wordmark files');
    mine.remove();
    theirs.remove();
    assert.deepEqual(shape(pageNav), shape(homeNav));
  },

  'the spacer under the fixed header matches the homepage'() {
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(home));
    assert.equal(spacer(page).attrs.class, 'h-16 lg:h-[68px]');
  },

  'the header and masthead rules match the homepage, at the standard wordmark size'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(homeHtml);
    const shared = key => /\.home-(nav|masthead)/.test(key);
    const pick = rules => Object.fromEntries([...rules].filter(([key]) => shared(key)).sort());
    assert.ok(Object.keys(pick(theirs)).length >= 6, 'the homepage still defines its header rules inline');
    assert.deepEqual(pick(mine), pick(theirs));
    assert.deepEqual([...mine].filter(([key]) => /wordmark|-brand/.test(key)), [
      ['|.site-wordmark', 'display: block; height: 2.5rem; width: auto; max-width: none;'],
      ['@media (min-width: 1180px)|.site-wordmark', 'height: 2.75rem;'],
    ]);
    // Apart from hiding it in print, the page does not restyle the header.
    assert.ok(![...mine.keys()].some(key => !key.startsWith('@media print|') && /\.nav-bar|\.h-16/.test(key)));
  },

  'the footer, reading-surface, share and focus rules match the About page'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(aboutHtml);
    // Every rule this page borrows, under About's own selector. Rules whose
    // selector names a .tips-* class are this page's own.
    const borrowed = [...mine.keys()].filter(key =>
      !/\.tips-/.test(key) && /\.about-|\.footer-|\.home-footer|\.share-toast|\.back-to-top|:focus-visible/.test(key));
    assert.ok(borrowed.length >= 20, `expected the shared rules to be present, found ${borrowed.length}`);
    for (const key of borrowed) {
      assert.ok(theirs.has(key), `"${key}" is not an About rule; give Secure Tips-only rules a .tips-* selector`);
      assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from the About page`);
    }
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    // The deployed stylesheet has none of these classes (apart from the shared
    // footer tooltip), so each one used in the markup needs its rule here.
    for (const name of [...used].filter(c => /^(about|tips|footer|site)-/.test(c) && !['footer-tooltip', 'site-brand'].includes(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
  },

  'the title, canonical, social metadata and structured data are intact'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.ok(pageHtml.includes(`<title>${PAGE_TITLE}</title>`));
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="twitter:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    const description = "How to contact Restoring Democracy's Promise with a tip, including Signal, email, and practical guidance for protecting sensitive sources.";
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      assert.equal(meta(sel), description, sel);
    }
    const image = 'https://restoring-democracy.org/assets/og/Banner_RDP_Gen3_Gold_Aperture_1536.png';
    assert.equal(meta('meta[property="og:image"]'), image);
    assert.equal(meta('meta[name="twitter:image"]'), image);
    assert.deepEqual(JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent), {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: "Secure Tips — Restoring Democracy's Promise",
      url: PAGE_URL,
      dateModified: REVISED,
      isPartOf: { '@type': 'WebSite', name: "Restoring Democracy's Promise", url: 'https://restoring-democracy.org/' },
      publisher: { '@type': 'Organization', name: "Restoring Democracy's Promise", url: 'https://restoring-democracy.org/' },
    });
  },

  'the visible revision date matches dateModified and stays understated'() {
    const times = page.querySelectorAll('time');
    assert.equal(times.length, 1);
    const time = times[0];
    assert.equal(time.getAttribute('datetime'), REVISED);
    const shown = new Date(`${REVISED}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    assert.equal(text(time), shown);
    assert.equal(text(time.parentElement), `Last updated ${shown}`);
    assert.ok(main.contains(time) && !page.querySelector('header.home-masthead').contains(time), 'below the guidance, not in the masthead');
    assert.equal(time.parentElement.getAttribute('class'), 'tips-updated');
  },

  'the masthead is text only and reads as approved'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button, a').length, 0);
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(h1.children.length, 0);
    assert.equal(text(h1), 'Secure Tips');
    assert.equal(h1.getAttribute('class'), home.querySelector('header.home-masthead h1').getAttribute('class'));
    assert.deepEqual([...masthead.querySelectorAll('p')].map(text), [
      'Have documents, firsthand information or context that could inform an investigation? We welcome tips from the public. You don’t need the whole story. We verify information independently.',
    ]);
    assert.equal(main.querySelectorAll('img, picture, svg').length, 0, 'no images or decoration in the guidance');
  },

  'the headings are the approved ones, in title case, in a valid order'() {
    assert.deepEqual([...main.querySelectorAll('h2')].map(text), [
      'Before You Contact Us', 'How to Reach Us', 'Confidentiality and Anonymity',
      'What Helps Us Verify a Tip', 'Protecting Yourself', 'Your First Message',
    ]);
    assert.deepEqual([...main.querySelectorAll('h3')].map(text), ['Signal', 'Email']);
    const levels = [...page.querySelectorAll('h1, h2, h3, h4, h5, h6')].map(h => Number(h.tagName[1]));
    assert.equal(levels[0], 1);
    levels.reduce((prev, level) => { assert.ok(level <= prev + 1, `heading level jumps from ${prev} to ${level}`); return level; });
    assert.equal(page.querySelectorAll('h4, h5, h6').length, 0);
    // Title case is in the text itself: every heading and label starts each
    // significant word with a capital, and no rule changes letter case.
    const labels = [...main.querySelectorAll('h2, h3, dt, .tips-method-label, .tips-id-label, button')].map(text);
    assert.equal(labels.length, 6 + 2 + 8 + 2 + 2 + 2);
    for (const label of labels) {
      label.replace(/:$/, '').split(/[\s-]+/).forEach((word, i) => {
        if (i > 0 && SMALL_WORDS.has(word.toLowerCase())) return;
        assert.match(word, /^[A-Z]/, `"${label}" is not in title case`);
      });
    }
    const mainRules = [...inlineRules(pageHtml)].filter(([key]) => /\.tips-/.test(key)).map(([, body]) => body).join(' ');
    assert.doesNotMatch(mainRules, /text-transform/, 'this page\'s own rules never change letter case');
    assert.doesNotMatch(inlineCss(pageHtml), /text-transform:\s*capitalize/);
  },

  'the section ids and the #reach-us deep link are preserved'() {
    const reach = page.getElementById('reach-us');
    assert.equal(reach.tagName, 'H2', '#reach-us stays on the heading, as before');
    assert.equal(text(reach), 'How to Reach Us');
    const sections = [...main.querySelectorAll('section')];
    assert.deepEqual(sections.map(s => s.getAttribute('aria-labelledby')),
      ['before-you-contact-us', 'reach-us', 'confidentiality', 'verify', 'protecting-yourself', 'first-message']);
    for (const section of sections) {
      const label = page.getElementById(section.getAttribute('aria-labelledby'));
      assert.ok(label && label.tagName === 'H2' && section.contains(label));
    }
    const ids = [...page.querySelectorAll('[id]')].map(el => el.id);
    assert.equal(new Set(ids).size, ids.length, 'no duplicate ids');
  },

  'the source-protection notice comes first and reads as approved'() {
    const first = main.querySelector('section');
    assert.equal(first.getAttribute('aria-labelledby'), 'before-you-contact-us');
    const notice = first.querySelector('.tips-notice');
    assert.deepEqual([...first.querySelectorAll('p')].map(text), [
      'If your tip concerns your employer or agency, avoid work devices, accounts and networks. Use Signal for sensitive information. Avoid ordinary calls, texts and email for sensitive matters. No communication method is risk-free.',
    ]);
    assert.ok(notice.contains(first.querySelector('p')));
    // It precedes both contact identifiers in the document.
    const before = (a, b) => Boolean(a.compareDocumentPosition(b) & 4);
    assert.ok(before(notice, page.getElementById('signal-username')));
    assert.ok(before(notice, page.getElementById('tip-email')));
  },

  'Signal comes first, with its guidance and the exact username'() {
    const methods = [...sectionOf('reach-us').querySelectorAll('article.tips-method')];
    assert.equal(methods.length, 2);
    const signal = methods[0];
    assert.ok(signal.classList.contains('tips-method-preferred'), 'the preferred channel keeps its emphasis');
    assert.equal(methods[1].classList.contains('tips-method-preferred'), false);
    assert.deepEqual([...signal.querySelectorAll('h3, p')].map(text), [
      'Signal',
      'Preferred for Sensitive Tips',
      'Signal Username:',
      'Signal messages and files are end-to-end encrypted. If identifying yourself could put you at risk, contact us before sending documents or sensitive details so we can discuss how to proceed.',
      'If anonymity is important, review your Signal profile and phone number privacy settings before contacting us.',
    ]);
    const id = page.getElementById('signal-username');
    assert.ok(signal.contains(id));
    // The username and its copy control come straight after the "Preferred"
    // label and ahead of the explanatory paragraphs, so a reader on a phone
    // meets the username without scrolling through the guidance first.
    const label = signal.querySelector('.tips-method-label');
    const idLabel = page.getElementById('signal-username-label');
    const row = id.parentElement;
    const prose = signal.querySelector('.about-prose');
    assert.ok(label.nextElementSibling === idLabel, 'the username label follows the Preferred label directly');
    assert.ok(idLabel.nextElementSibling === row, 'then the username row');
    assert.deepEqual([...row.children].map(el => el.tagName.toLowerCase()), ['code', 'button', 'span'], 'username, Copy Username, status');
    assert.equal(text(row.querySelector('button')), 'Copy Username');
    assert.ok(row.nextElementSibling === prose, 'then the explanatory paragraphs');
    assert.ok(prose.nextElementSibling === null, 'and nothing after them');
    assert.equal(prose.querySelectorAll('p').length, 2);
    assert.equal(id.textContent, SIGNAL_USERNAME, 'exactly the username, with no surrounding whitespace');
    assert.equal(id.children.length, 0);
  },

  'the Signal username is the same everywhere, with no deep link or QR code'() {
    const found = pageHtml.match(/restoredemocracy[.\w-]*/g);
    assert.deepEqual(found, [SIGNAL_USERNAME, SIGNAL_USERNAME], 'once in the guidance and once in the footer');
    assert.ok(text(page.querySelector('footer')).includes(`Signal${SIGNAL_USERNAME}`) || text(page.querySelector('footer')).includes(`Signal ${SIGNAL_USERNAME}`));
    assert.doesNotMatch(pageHtml, /signal\.me|signal\.org|sgnl:|signal\.art|qr/i);
    assert.doesNotMatch(pageJs, /signal\.me|sgnl:/i);
  },

  'email is second, for low-risk tips, with the exact address and mailto link'() {
    const email = sectionOf('reach-us').querySelectorAll('article.tips-method')[1];
    assert.deepEqual([...email.querySelectorAll('h3, p')].map(text), [
      'Email',
      'For Low-Risk Tips',
      'Use email for nonsensitive information or to arrange another way to communicate. Standard email is not end-to-end encrypted.',
      'Tip Email:',
    ]);
    const link = page.getElementById('tip-email');
    assert.ok(email.contains(link));
    assert.equal(link.getAttribute('href'), `mailto:${TIP_EMAIL}`);
    assert.equal(link.textContent, TIP_EMAIL, 'the address reads exactly, whatever line-break hints it carries');
    // The only markup inside the address is a line-break opportunity after
    // its first full stop; nothing truncates or hides any of it.
    assert.deepEqual([...link.children].map(el => el.tagName), ['WBR']);
    assert.equal(link.innerHTML, 'restoringdemocracyspromise.<wbr>scoop255@passmail.net');
    assert.doesNotMatch([...inlineRules(pageHtml)].filter(([key]) => /\.tips-id/.test(key)).map(([, body]) => body).join(' '),
      /text-overflow|overflow:\s*hidden|white-space:\s*nowrap|-webkit-line-clamp/);
    assert.equal(text(sectionOf('reach-us').querySelector('.tips-note')), 'This tip line is not monitored continuously.');
    assert.deepEqual([...main.querySelectorAll('a')].map(a => a.getAttribute('href')), [`mailto:${TIP_EMAIL}`], 'the only link in the guidance');
  },

  'both email addresses are fenced off from edge email rewriting'() {
    // Cloudflare's email obfuscation replaces addresses with a placeholder
    // that only JavaScript can restore. <!--email_off--> keeps these as
    // written, so they read correctly and the mailto links work without it.
    const fenced = [...pageHtml.matchAll(/<!--email_off-->([\s\S]*?)<!--\/email_off-->/g)].map(m => m[1]);
    assert.equal(fenced.length, 2);
    assert.ok(fenced[0].includes(`href="mailto:${TIP_EMAIL}"`));
    assert.ok(fenced[1].includes('href="mailto:webmaster@restoring-democracy.org"'));
    const outside = pageHtml.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, '');
    assert.doesNotMatch(outside, /mailto:|[\w.]+@[\w-]+\.(?:net|org|com)/, 'no address outside the fences');
    assert.doesNotMatch(pageHtml, /__cf_email__|email-protection/);
  },

  'confidentiality keeps its distinctions and promises nothing it cannot keep'() {
    assert.deepEqual([...sectionOf('confidentiality').querySelectorAll('p')].map(text), [
      'If you wish to remain anonymous, speak off the record or provide information on background, tell us before sharing sensitive details. We will agree on those terms before proceeding.',
    ]);
    const guidance = text(main);
    for (const qualification of [
      'No communication method is risk-free.',
      'Avoid ordinary calls, texts and email for sensitive matters.',
      'Standard email is not end-to-end encrypted.',
      'This tip line is not monitored continuously.',
      'may also identify you',
      'when practical',
    ]) assert.ok(guidance.includes(qualification), qualification);
    assert.doesNotMatch(guidance, /guarantee|100%|completely|absolute|fully (?:secure|anonymous)|untraceable|cannot be traced|privilege|retaliat|leaves? no (?:record|trace)|no logs/i);
  },

  'what helps us verify a tip: four labelled items'() {
    assert.deepEqual(pairs('verify'), [
      ['Documents and Records', 'Original files, correspondence, contracts, filings, meeting minutes or public records.'],
      ['What Happened', 'A brief description of the event, decision or practice.'],
      ['Independent Verification', 'People, agencies or records that could corroborate the information.'],
      ['Timeline', 'Relevant dates, changes or ongoing developments.'],
    ]);
  },

  'protecting yourself: four labelled items with their qualifications'() {
    assert.deepEqual(pairs('protecting-yourself'), [
      ['Avoid Workplace Systems', 'Use personal devices, accounts and networks when practical. Avoid workplace cloud storage for sensitive material.'],
      ['Start With a Brief Description', 'Limit identifying details until we discuss how to proceed.'],
      ['Preserve Original Documents', 'Files and metadata may be important evidence and may also identify you. Do not alter original files just to contact us. Contact us before transferring sensitive material.'],
      ['Mention Deadlines', 'If timing matters, include that information in your first Signal message.'],
    ]);
    assert.equal(main.querySelectorAll('dl').length, 2);
    assert.equal(main.querySelectorAll('dl > div > dt').length, 8);
    assert.equal(main.querySelectorAll('dl > div > dd').length, 8);
  },

  'your first message: an optional example, not a form'() {
    const section = sectionOf('first-message');
    const template = section.querySelector('.tips-template');
    assert.equal(template.getAttribute('aria-label'), 'Example first message');
    assert.deepEqual([...template.querySelectorAll('p')].map(text), [
      'I have information about [subject or agency].',
      'What happened: [brief description].',
      'Available evidence: [documents, records or firsthand knowledge].',
      'Relevant dates: [timeframe].',
      'Confidentiality concerns: [if applicable].',
    ]);
    const around = [...section.querySelectorAll('.about-prose > p:not(.tips-updated)')].map(text);
    assert.deepEqual(around, [
      'If you’re unsure how to begin, use this example. Include only what you can safely share.',
      'Share only what you are comfortable providing initially. We can ask follow-up questions.',
    ]);
    assert.equal(page.querySelectorAll('form, input, textarea, select, iframe, embed, object').length, 0, 'no submission form or embedded service anywhere on the page');
    assert.doesNotMatch(text(template), /name|phone|address|employer:|identify me/i, 'the example asks for nothing that identifies the sender');
    // The promotional sentence that followed this section is gone.
    assert.doesNotMatch(text(main), /subscribe|Investigations Desk|published reporting/i);
  },

  'the footer keeps this page\'s destinations, contact address and Signal username'() {
    assert.deepEqual([...page.querySelectorAll('footer a')].map(a => a.getAttribute('href')), [
      '/journalism/', '/dream_machine/', '/iowa-doge-pension-privatize/', '/the-god-machine/', '/pincer-dataviz/',
      '/about/', '/analytics/', '/#standards', '/privacy-policy/',
      'mailto:webmaster@restoring-democracy.org',
      'https://investigations.restoring-democracy.org', 'https://www.ire.org/', '/privacy-policy/',
    ]);
    const footer = text(page.querySelector('footer'));
    for (const line of ['Quantifying the Truth', 'Engineering Precision Journalism', 'Independent · Evidence-driven · Document-first',
      'webmaster@restoring-democracy.org', SIGNAL_USERNAME, '© 2023–2026 Restoring Democracy\'s Promise. All rights reserved.']) {
      assert.ok(footer.includes(line), line);
    }
    for (const a of page.querySelectorAll('footer a[href^="/"]')) {
      const target = a.getAttribute('href').replace(/#.*$/, '');
      assert.ok(fs.existsSync(path.join(root, target, 'index.html')), `${target} exists in the repository`);
    }
    const footerImgs = [...page.querySelectorAll('footer img')];
    assert.equal(footerImgs.length, 1);
    assert.match(footerImgs[0].getAttribute('src'), /Banner_RDP_Gen3_Gold_Aperture_Clear/);
  },

  'same-page fragment links resolve, and Standards points at the homepage'() {
    for (const a of page.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      assert.ok(id && page.getElementById(id), `#${id} must exist on the Secure Tips page`);
    }
    assert.equal(page.querySelectorAll('a[href="#standards"]').length, 0);
    assert.equal(page.querySelectorAll('nav a[href="/#standards"]').length, 2);
    assert.ok(home.getElementById('standards'), 'the homepage still has the section the link targets');
  },

  'the whole standard wordmark is one home link, with no shutter button'() {
    const { document, link } = load();
    assert.equal(document.querySelectorAll('nav a[href="/"]').length, 1);
    assert.ok(link.classList.contains('site-brand'));
    const imgs = [...document.querySelectorAll('nav.nav-bar img')];
    assert.equal(imgs.length, 1, 'one image in the header');
    const img = imgs[0];
    assert.ok(link.contains(img));
    assert.equal(img.getAttribute('src'), `${WORDMARK}-240.png`);
    assert.equal(img.getAttribute('class'), 'site-wordmark');
    assert.equal(img.getAttribute('alt'), "Restoring Democracy's Promise home");
    assert.equal(img.getAttribute('width'), '240');
    assert.equal(img.getAttribute('height'), '80');
    assert.equal(img.closest('picture').querySelector('source').getAttribute('srcset'), `${WORDMARK}-240.webp 240w, ${WORDMARK}-360.webp 360w`);
    assert.equal(link.hasAttribute('aria-label'), false);
    assert.equal(text(link), '');
    assert.equal(link.querySelectorAll('button').length, 0);
    assert.equal(link.parentElement.querySelectorAll(':scope > button:not(#mobile-toggle)').length, 0);
    assert.doesNotMatch(pageHtml, /Square_logo_transparent|rdp-analytics-wordmark/, 'no other logo on the page');
  },

  'nothing cancels a tap on the wordmark, and the vault shortcut is not on this page'() {
    const t = load();
    const img = t.link.querySelector('img');
    assert.equal(t.click(t.link), false, 'keyboard or pointer activation of the link');
    assert.equal(t.click(img), false, 'a tap anywhere on the artwork');
    assert.equal(t.click(t.link, { ctrlKey: true }), false, 'Ctrl-click');
    assert.equal(t.click(t.link, { metaKey: true }), false, 'Cmd-click');
    for (let i = 0; i < 12; i++) assert.equal(t.click(img), false, 'quick repeated taps are still plain link activations');
    assert.equal(t.location.href, PAGE_URL, 'the script leaves the link to the browser');
    // The shortcut belongs to the homepage alone.
    assert.doesNotMatch(pageJs, /vault|main-logo/);
    assert.doesNotMatch(legacyJs, /vault|main-logo/);
    assert.doesNotMatch(pageHtml, /vault\.html|id="main-logo"/);
    assert.match(read('assets', 'js', 'pages', 'home.js'), /vault\.html/, 'the homepage keeps it');
  },

  'the page loads two same-origin scripts and nothing else that executes'() {
    const srcs = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT]);
    assert.ok(page.querySelector('script[src="/assets/js/actions.js"]').hasAttribute('defer'));
    assert.equal(page.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.equal(page.querySelectorAll('script').length, 3, 'two scripts and the JSON-LD data block');
    assert.doesNotMatch(pageHtml, /\son[a-z]+\s*=/i, 'no inline event handlers');
    assert.match(actionsJs, /shareThisPage:\s*function/, 'shareThisPage is a registered action');
  },

  'source privacy: no analytics of any kind on the page or in its scripts'() {
    const trackers = /goatcounter|gc\.zgo\.at|googletagmanager|google-analytics|gtag\(|dataLayer|plausible|umami|cloudflareinsights|clarity\.ms|usefathom|hotjar|fullstory|segment\.|mixpanel|matomo|facebook\.net|doubleclick/i;
    assert.doesNotMatch(pageHtml, trackers);
    assert.doesNotMatch(pageJs, trackers);
    assert.doesNotMatch(legacyJs, trackers);
    assert.doesNotMatch(actionsJs, trackers);
    // The route stays on the analytics audit's exclusion list.
    assert.match(read('scripts', 'audit_analytics.py'), /"secure-tips\/": "source-contact and source-intake pages"/);
    // It also stays out of the generated Markdown companions.
    assert.doesNotMatch(read('scripts', 'build_markdown.js'), /secure-tips/);
    assert.equal(fs.existsSync(path.join(root, 'secure-tips', 'index.md')), false);
  },

  'source privacy: every resource the page loads is same-origin'() {
    // Anything the browser fetches without being asked: scripts, styles,
    // images, fonts, preloads, frames, media.
    const loaded = [...pageHtml.matchAll(/<(script|link|img|source|iframe|video|audio|embed|object|track)\b[^>]*?\s(?:src|href|srcset|data|poster)="([^"]+)"/gi)]
      .map(m => ({ tag: m[1].toLowerCase(), url: m[2], html: m[0] }));
    assert.ok(loaded.length >= 20);
    for (const { tag, url, html } of loaded) {
      for (const candidate of url.split(',').map(part => part.trim().split(/\s+/)[0])) {
        if (candidate.startsWith('/') && !candidate.startsWith('//')) continue;
        // The canonical link names the page's own public address and is not fetched.
        assert.ok(tag === 'link' && /rel="canonical"/.test(html) && candidate === PAGE_URL, `${html} loads from another origin`);
      }
    }
    assert.doesNotMatch(pageHtml, /rel="(?:preconnect|dns-prefetch|prefetch|prerender)"/i);
    const css = inlineCss(pageHtml);
    assert.doesNotMatch(css, /url\(|@import|@font-face/i, 'the page styles fetch nothing');
    // Links a reader may choose to follow lead only to the publication's own
    // sites and the existing IRE membership link.
    const hosts = [...page.querySelectorAll('a[href^="http"]')].map(a => new URL(a.getAttribute('href')).host);
    assert.deepEqual([...new Set(hosts)].sort(), ['investigations.restoring-democracy.org', 'www.ire.org']);
    assert.equal(page.querySelectorAll('main a[href^="http"]').length, 0, 'none of them in the guidance itself');
  },

  'source privacy: nothing leaving the page carries a referrer'() {
    const policy = page.querySelectorAll('meta[name="referrer"]');
    assert.equal(policy.length, 1);
    assert.equal(policy[0].getAttribute('content'), 'no-referrer');
    // It is the first element in <head>, ahead of everything the page loads.
    assert.ok(page.head.firstElementChild === policy[0], 'the referrer policy is the first element in <head>');
    assert.doesNotMatch(pageHtml, /referrerpolicy=/i, 'no element weakens it');
  },

  'source privacy: the page script makes no request, stores nothing and never reads the clipboard'() {
    assert.doesNotMatch(pageJs, /fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image|\.src\s*=|import\s*\(|importScripts|postMessage/);
    assert.doesNotMatch(pageJs, /localStorage|sessionStorage|indexedDB|document\.cookie|caches\.|serviceWorker/);
    assert.doesNotMatch(pageJs, /readText|clipboard\.read\b|execCommand|addEventListener\(\s*['"](?:copy|cut|paste)/);
    assert.doesNotMatch(pageJs, /window\.location|location\.href|document\.referrer|navigator\.userAgent/, 'it never looks at where the reader is or came from');
    const writes = pageJs.match(/clipboard\.writeText\(/g);
    assert.equal(writes.length, 2, 'the clipboard is written in two places: sharing and the copy buttons');
  },

  'without JavaScript the identifiers are plain, readable text and no dead control shows'() {
    assert.equal(page.querySelectorAll('.reveal, .hero-enter, .hero-rise, .hero-section').length, 0);
    assert.ok(pageHtml.includes(`<code id="signal-username" class="tips-id">${SIGNAL_USERNAME}</code>`));
    assert.ok(pageHtml.includes(`href="mailto:${TIP_EMAIL}"`));
    const buttons = [...page.querySelectorAll('button[data-copy-target]')];
    assert.deepEqual(buttons.map(text), ['Copy Username', 'Copy Email']);
    for (const button of buttons) {
      assert.ok(button.hasAttribute('hidden'), 'hidden as served; the script that makes it work reveals it');
      assert.equal(button.getAttribute('type'), 'button');
    }
    assert.match(inlineCss(pageHtml), /\.tips-copy\[hidden\]\s*\{\s*display:\s*none;?\s*\}/, 'the hidden state survives the button\'s own display rule');
    assert.match(inlineCss(pageHtml), /code\.tips-id\s*\{[^}]*user-select:\s*all/, 'one tap selects the whole username');
    const skip = page.querySelector('body > a.skip-link');
    assert.equal(skip.getAttribute('href'), '#main-content');
    assert.equal(main.getAttribute('tabindex'), '-1');
  },

  async 'the copy controls copy exactly what is shown, only when pressed'() {
    const copied = [];
    const t = load({ clipboard: async value => { copied.push(value); } });
    await t.settle();
    assert.deepEqual(copied, [], 'nothing is copied when the page loads');
    const username = t.copyButton('signal-username');
    const email = t.copyButton('tip-email');
    assert.equal(username.hasAttribute('hidden'), false, 'the script reveals the control it can run');
    assert.equal(email.hasAttribute('hidden'), false);
    t.click(username);
    await t.settle();
    assert.deepEqual(copied, [SIGNAL_USERNAME]);
    assert.equal(t.status('signal-copy-status'), 'Username copied.');
    assert.equal(t.status('email-copy-status'), '');
    t.click(email);
    await t.settle();
    assert.deepEqual(copied, [SIGNAL_USERNAME, TIP_EMAIL]);
    assert.equal(t.status('email-copy-status'), 'Email copied.');
    t.pause();
    assert.equal(t.status('signal-copy-status'), '', 'the messages clear themselves');
    assert.equal(t.status('email-copy-status'), '');
    assert.deepEqual(t.reads, [], 'the clipboard is never read');
    assert.equal(t.selected.length, 0, 'nothing is selected when the copy succeeds');
    assert.equal(t.location.href, PAGE_URL, 'pressing a copy button goes nowhere');
    for (const id of ['signal-copy-status', 'email-copy-status']) {
      const region = t.document.getElementById(id);
      assert.equal(region.getAttribute('role'), 'status');
      assert.equal(region.getAttribute('aria-live'), 'polite');
    }
  },

  async 'when the browser will not copy, the identifier is selected for the reader'() {
    for (const clipboard of [undefined, async () => { throw new Error('denied'); }]) {
      const t = load({ clipboard });
      t.click(t.copyButton('signal-username'));
      await t.settle();
      assert.equal(t.selected.length, 1, 'one selection is made');
      assert.ok(t.selected[0] === t.document.getElementById('signal-username'), 'the username is selected');
      assert.equal(t.status('signal-copy-status'), 'Copying is not available here. The username is selected so you can copy it.');
      t.click(t.copyButton('tip-email'));
      await t.settle();
      assert.ok(t.selected[1] === t.document.getElementById('tip-email'), 'the email is selected');
      assert.equal(t.status('email-copy-status'), 'Copying is not available here. The email is selected so you can copy it.');
      assert.equal(t.prompts.length, 0, 'no blocking prompt');
    }
    // Where even selection is unavailable, the message says what to do.
    const t = load({ selection: false });
    t.click(t.copyButton('signal-username'));
    await t.settle();
    assert.equal(t.status('signal-copy-status'), 'Copying is not available here. Select the username to copy it.');
  },

  'the closed mobile menu is inert and hidden; the hamburger opens and closes it'() {
    const t = load();
    assert.equal(t.toggle.getAttribute('aria-controls'), 'mobile-menu');
    assert.deepEqual(t.menuState(), CLOSED, 'closed, inert and hidden as served, before any script runs');
    t.click(t.toggle);
    assert.deepEqual(t.menuState(), OPEN);
    t.click(t.toggle);
    assert.deepEqual(t.menuState(), CLOSED);
  },

  'choosing a destination or the share control closes the menu'() {
    for (const selector of ['a', 'button[data-action="shareThisPage"]']) {
      const t = load({ clipboard: async () => {} });
      t.click(t.toggle);
      assert.deepEqual(t.menuState(), OPEN);
      t.click(t.menu.querySelector(selector));
      assert.deepEqual(t.menuState(), CLOSED, selector);
    }
  },

  'Escape closes the open menu and returns focus to the toggle'() {
    const t = load();
    t.key('Escape');
    assert.deepEqual(t.menuState(), CLOSED);
    assert.ok(t.state.focused === null, 'Escape with the menu closed does nothing');
    t.click(t.toggle);
    t.key('Tab');
    assert.deepEqual(t.menuState(), OPEN, 'other keys leave the menu alone');
    t.key('Escape');
    assert.deepEqual(t.menuState(), CLOSED);
    assert.ok(t.state.focused === t.toggle, 'focus returns to the menu toggle');
  },

  'the header has two share controls and the page one share status region'() {
    const controls = page.querySelectorAll('[data-action="shareThisPage"]');
    assert.equal(controls.length, 2);
    for (const el of controls) {
      assert.equal(el.tagName, 'BUTTON');
      assert.ok(el.closest('nav.nav-bar'));
      assert.ok((el.getAttribute('aria-label') || el.textContent).trim());
    }
    const status = page.querySelectorAll('#share-status');
    assert.equal(status.length, 1);
    assert.equal(status[0].getAttribute('role'), 'status');
    assert.equal(status[0].getAttribute('aria-live'), 'polite');
    assert.equal(status[0].textContent, '', 'empty until there is something to say');
    assert.equal(page.querySelectorAll('#back-to-top').length, 1, 'one back-to-top control');
  },

  async 'sharing passes on the canonical address only, whatever is in the address bar'() {
    for (const href of [PAGE_URL, `${PAGE_URL}?ref=newsletter&id=42#reach-us`, 'https://deploy-preview-1--example.netlify.app/secure-tips/?x=1']) {
      const shared = [];
      const t = load({ href, share: async data => { shared.push({ ...data }); } });
      assert.equal(typeof t.context.shareThisPage, 'function', 'secure-tips-v3.js defines the action as a global');
      await t.context.shareThisPage();
      assert.deepEqual(shared, [{ title: PAGE_TITLE, url: PAGE_URL }], href);
      assert.equal(t.status(), 'Shared successfully.');
      t.pause();
      assert.equal(t.status(), '', 'the message clears itself');

      const copied = [];
      const c = load({ href, clipboard: async url => { copied.push(url); } });
      await c.context.shareThisPage();
      assert.deepEqual(copied, [PAGE_URL], href);
      assert.equal(c.status(), 'Link copied to clipboard.');
      assert.deepEqual(c.reads, []);
    }
  },

  async 'dismissing the share sheet says nothing and copies nothing'() {
    const copied = [];
    const abort = Object.assign(new Error('dismissed'), { name: 'AbortError' });
    const t = load({ share: async () => { throw abort; }, clipboard: async url => { copied.push(url); } });
    await t.context.shareThisPage();
    assert.equal(t.status(), '');
    assert.deepEqual(copied, []);
  },

  async 'share falls back to the clipboard, then to the canonical link for manual copying'() {
    const copied = [];
    const t = load({ share: async () => { throw new Error('not allowed'); }, clipboard: async url => { copied.push(url); } });
    await t.context.shareThisPage();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');
    // Neither the share sheet nor the clipboard: the status line gives the
    // canonical address itself, whatever the address bar holds.
    const ARRIVED = [PAGE_URL, `${PAGE_URL}?ref=newsletter&id=42#reach-us`, 'https://deploy-preview-1--example.netlify.app/secure-tips/?x=1#reach-us'];
    for (const href of ARRIVED) {
      for (const clipboard of [undefined, async () => { throw new Error('denied'); }]) {
        const f = load({ href, clipboard });
        await f.context.shareThisPage();
        assert.equal(f.status(), `Sharing is not available here. Copy this link: ${PAGE_URL}`, href);
        const region = f.document.getElementById('share-status');
        assert.doesNotMatch(region.innerHTML, /[?#]|newsletter|netlify|ref=|reach-us/, 'no query, fragment or other host is shown');
        const link = region.querySelector('.tips-share-url');
        assert.equal(link.textContent, PAGE_URL);
        assert.equal(link.tagName.toLowerCase(), 'span', 'plain selectable text, not a link that could be followed with a referrer');
        assert.equal(f.selected.length, 1, 'the address is selected for the reader');
        assert.ok(f.selected[0] === link, 'and it is the canonical address that is selected');
        assert.equal(f.prompts.length, 0, 'no blocking prompt');
        assert.deepEqual(f.reads, []);
      }
    }
    assert.doesNotMatch(pageJs, /browser bar|address bar's URL|copy the URL from/i, 'the reader is never sent to the address bar');
    assert.doesNotMatch(pageJs, /location\.(?:href|search|hash|pathname)|document\.URL|documentURI|baseURI/, 'the script never reads the current address');
  },

  async 'the link for manual copying stays until the reader dismisses it'() {
    const open = async () => { const t = load(); await t.context.shareThisPage(); return t; };
    const shown = `Sharing is not available here. Copy this link: ${PAGE_URL}`;
    // It does not time out: a reader needs as long as it takes to copy it.
    let t = await open();
    t.pause(); t.pause();
    assert.equal(t.status(), shown);
    // A press on the message keeps it open and selects the address again.
    const link = t.document.querySelector('#share-status .tips-share-url');
    t.click(link);
    assert.equal(t.status(), shown);
    assert.equal(t.selected.length, 2);
    assert.ok(t.selected[1] === link, 'the canonical address is selected again');
    t.click(t.document.getElementById('share-status'));
    assert.equal(t.status(), shown);
    assert.ok(t.selected[2] === link);
    // A click elsewhere closes it.
    t.click(t.document.querySelector('main'));
    assert.equal(t.status(), '');
    // The press that opened it does not close it in the same breath.
    t = await open();
    t.click(t.document.querySelector('[data-action="shareThisPage"]'));
    assert.equal(t.status(), shown);
    // Escape closes it.
    t = await open();
    t.pause();
    t.key('Escape');
    assert.equal(t.status(), '');
    // Sharing again replaces it with the new outcome.
    const copied = [];
    t = load({ clipboard: async url => { if (!copied.length && !t.allow) throw new Error('denied'); copied.push(url); } });
    await t.context.shareThisPage();
    assert.equal(t.status(), shown);
    t.allow = true;
    await t.context.shareThisPage();
    assert.equal(t.status(), 'Link copied to clipboard.');
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.document.querySelectorAll('#share-status .tips-share-url').length, 0);
    // The new outcome is an ordinary status message again: a click elsewhere
    // does not wipe it, and a click on it selects nothing.
    const before = t.selected.length;
    t.click(t.document.querySelector('main'));
    t.click(t.document.getElementById('share-status'));
    assert.equal(t.status(), 'Link copied to clipboard.');
    assert.equal(t.selected.length, before);
  },

  'the page loads only the versioned script, never the legacy path'() {
    assert.equal(page.querySelectorAll(`script[src="${PAGE_SCRIPT}"]`).length, 1);
    assert.equal(page.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.ok(!pageHtml.includes(`${LEGACY_SCRIPT}"`), 'no reference to the legacy path anywhere in the page');
    assert.doesNotMatch(PAGE_SCRIPT, /\?/, 'versioned by filename: no reliance on query strings reaching the cache key');
  },

  'the previous script is still served, unchanged, at its old path'() {
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256,
      `${LEGACY_SCRIPT} is frozen for cached copies of the previous Secure Tips page; put new behaviour in a new versioned file`);
    assert.notEqual(legacyJs, pageJs);
  },

  async 'why the paths differ: the previous script cannot run the new page\'s controls'() {
    // Had the new page kept the old path, a cached copy of the previous
    // script would run against it: the copy buttons would never appear, a
    // closed menu would stay inert when opened, and sharing would pass on
    // whatever was in the address bar.
    const copied = [];
    const href = `${PAGE_URL}?ref=newsletter#reach-us`;
    const t = load({ code: legacyJs, href, clipboard: async url => { copied.push(url); } });
    assert.ok(t.copyButton('signal-username').hasAttribute('hidden'));
    t.click(t.toggle);
    assert.equal(t.menuState().inert, true, 'the legacy script opens the menu but leaves it inert');
    t.context.window.location = t.location;
    await vm.runInNewContext('shareThisPage()', t.context);
    assert.deepEqual(copied, [href], 'the legacy script shares the address bar, query string and fragment included');
    assert.equal(t.status(), '');
  },

  async 'a cached copy of the previous Secure Tips page still works with the script it loads'() {
    const copied = [];
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs, clipboard: async url => { copied.push(url); } });
    t.click(t.toggle);
    assert.equal(t.menuState().open, true);
    assert.equal(t.menuState().expanded, 'true');
    t.click(t.menu.querySelector('a'));
    assert.equal(t.menuState().open, false);
    t.context.window.location = t.location;
    await vm.runInNewContext('shareThisPage()', t.context);
    assert.deepEqual(copied, [PAGE_URL]);
    // There the logo and the RDP text sit inside the home link, and the
    // script has no handler on them.
    assert.equal(t.click(t.link.querySelector('img')), false);
    assert.equal(t.click(t.link.querySelector('span')), false);
    assert.equal(t.location.href, PAGE_URL);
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
