// Regression tests for the Key Investigations page (/journalism/): its
// header, directory content, Latest Investigations feed, scripts and
// Markdown companion.
//
// /journalism/ carries the AI Use header (with Key Investigations marked as
// the current page), masthead, back-to-top control and footer rules: the same
// markup, and the same rules in its own inline <style> (the stylesheet is
// cached separately from the HTML, so the page ships what it needs). These
// tests compare the committed journalism/index.html with the committed
// ai-use/index.html and with the entries, descriptions and links the page had
// before its redesign (ORIGINAL, below), and run the real
// /assets/js/pages/journalism-v2.js:
//   1. The header is the AI Use header, control for control, with this page
//      current; the whole wordmark is one home link; no vault shortcut.
//   2. Every rule shared with AI Use is identical.
//   3. Title, canonical, robots, metadata and structured data; the flagship
//      ItemList agrees with the visible flagship investigations; publisher
//      and website identities are the homepage's.
//   4. The masthead is text only, with no dates or version.
//   5. The five sections keep their ids, order and title-case headings.
//   6. Every flagship investigation, series, exhibit and subject keeps its
//      title, description and destinations, in order.
//   7. Latest Investigations: six rows from the committed feed in the HTML,
//      the same markup the script renders, and the revision rule (an older,
//      equal, missing or malformed revision never replaces newer rows).
//   8. Mixed caches: the versioned script for this page, the previous page's
//      scripts frozen and still working with the current JSON.
//   9. Scripts: actions.js, the versioned page script and GoatCounter only.
//  10. The mobile menu, back-to-top, canonical-only sharing.
//  11. Without JavaScript: content, feed rows and footer links are in the
//      HTML; email addresses are fenced from Cloudflare's obfuscation.
//  12. The Markdown companion carries the directory and no interface text.
//
// fetch, navigator.share and the clipboard are always mocks. Nothing here
// makes a network request.
//
// Run: npm run test:journalism
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('journalism', 'index.html');
const aiUseHtml = read('ai-use', 'index.html');
const homeHtml = read('index.html');
const markdown = read('journalism', 'index.md');
const feedJson = JSON.parse(read('latest-investigations.json'));
const PAGE_URL = 'https://restoring-democracy.org/journalism/';
const PAGE_TITLE = "Key Investigations | Restoring Democracy's Promise";
const DESCRIPTION = 'Explore flagship investigations, evidence vaults, public records, and continuing accountability reporting from Restoring Democracy’s Promise.';
const PAGE_SCRIPT = '/assets/js/pages/journalism-v2.js';
const pageJs = read('assets', 'js', 'pages', 'journalism-v2.js');
// The previous page's two scripts, frozen: cached copies of the previous page
// still load them from these paths. Change them only by adding a new
// versioned file.
const LEGACY = {
  'journalism.js': 'e6b57eccc72e82e20c61668a981cb7390354bb56e79503964f7a3c72c57cfc9c',
  'journalism-2.js': '60520d51e749b7208b3264bdf21a526f5fb8d0aeff002671eb0a80fb3c208a92',
};
const legacyMenuJs = read('assets', 'js', 'pages', 'journalism.js');
const legacyFeedJs = read('assets', 'js', 'pages', 'journalism-2.js');
const actionsJs = read('assets', 'js', 'actions.js');

const SECTIONS = [
  ['flagship-investigations', 'Flagship Investigations'],
  ['investigative-series', 'Investigative Series'],
  ['latest-desk', 'Latest Investigations'],
  ['evidence-vaults', 'Evidence Vaults and Exhibits'],
  ['browse-by-subject', 'Browse by Subject'],
];
// Every entry as it stood before the redesign (taken from the previous
// journalism/index.html): title, description and [destination, link text].
// Two descriptions carry publisher-approved revisions from the PR #267
// review: The ALPR Leviathan ("rapidly expanding" became "expanding") and
// The National Grid ("a live-style exhibit" became "an interactive exhibit").
const ORIGINAL = {
  flagship: [
    ["The God Machine","How model legislation, dark-money networks, faith-based credentialing, and a tax-exempt nonprofit created a pipeline for placing religious chaplains in public schools.",[["/the-god-machine/","Read the investigation"],["/credentialing-gap/","Explore the evidence"]]],
    ["The Pincer Movement","A systems-level investigation mapping the ideological, financial, and organizational architecture behind coordinated attacks on democratic institutions.",[["/pincer-dataviz/","Open the interactive dossier"],["/pincer-financial/","Follow the money"],["https://investigations.restoring-democracy.org/p/exclusive-the-pincer-movement","Read the original investigation"]]],
    ["The Cross and the Capitol","A multipart investigation into the pipeline connecting churches, advocacy networks, model legislation, and state political power.",[["/cross-and-capitol/","Open the series hub"]]],
    ["SAVE and the National Identity Layer","How an immigration-status verification system expanded into licensing, voter screening, identity resolution, and cross-agency governance.",[["/save_america_act/","Read the investigation"],["/save_iowa/","Open the Iowa case study"]]],
    ["The ALPR Leviathan","Public records, contracts, policies, and data flows behind Iowa’s expanding automated license-plate surveillance network.",[["/alpr-trap/","Open the interactive exhibit"],["/iowa-alpr-reform/","Read the bill analysis"]]],
    ["IPERS and Pension Privatization","Investigations into conflicts of interest, private-market fees, governance failures, and efforts to redirect public retirement assets.",[["/iowa-doge-pension-privatize/","Launch the interactive investigation"],["/ipers-wiggins/","Read the court-filing exhibit"]]],
    ["The DEI Hoax","A statistical and documentary examination of Iowa’s six-hour investigation announcement—and the silence that followed.",[["https://investigations.restoring-democracy.org/p/the-dei-hoax-iowas-attorney-general","Read the investigation"]]],
  ],
  series: [
    ["The Cross and the Capitol","Iowa’s church-to-statehouse pipeline, traced across five parts.",[["/cross-and-capitol/","Open series"]]],
    ["The Pincer Movement","The ideological and financial architecture behind coordinated institutional pressure.",[["/pincer-dataviz/","Explore coverage"]]],
    ["SAVE and Identity Infrastructure","A verification system becoming a national identity layer, from federal bill to state contract.",[["/save_america_act/","Open series"]]],
    ["Surveillance and ALPR Systems","Plate readers, contracts, and the data flows behind warrantless location tracking.",[["/alpr-trap/","Explore coverage"]]],
    ["IPERS and Public Finance","Pension governance, fees, and the push to redirect public retirement assets.",[["/ipers-wiggins/","View investigation"]]],
    ["RAGA and State Power","Out-of-state money moving through attorney general races, and the national machine behind it.",[["/infographics/bird-raga-money-trail/","View the money trail"],["https://investigations.restoring-democracy.org/p/bird-thanked-iowa-the-money-came","Read the investigation"]]],
  ],
  vaults: [
    ["Interactive Map","The God Machine Network","Interactive node map of the organizations, funders, and legislation behind the chaplain pipeline.",[["/god-machine-flowchart/","Open the interactive dossier"]]],
    ["Sourcing Dossier","The Credentialing Gap","Side-by-side qualification comparison between licensed school counselors and certified chaplains.",[["/credentialing-gap/","Open the dossier"]]],
    ["Document Collection","The Assembly Line, Unpacked","Computational comparison of model-legislation language across multi-state chaplain bills.",[["/assembly-line-unpacked/","Open the analysis"]]],
    ["Interactive Map","The Pincer Movement Network","Alliance network, timeline of convergence, funding, and tactics in one interactive dossier.",[["/pincer-dataviz/","Launch the visualization"]]],
    ["Data Visualization","The Financial Superhighway","Interactive timeline of the Marble Freedom Trust financial network.",[["/pincer-financial/","Launch the timeline"]]],
    ["Data Visualization","The Pincer Movement Infographic","High-level visual summary of key findings, major players, and core concepts.",[["/pincer-infographic/","View the infographic"]]],
    ["Document Collection","The Confidential SAVE MOU","The DOJ memorandum, its purge clock, and the data keys behind voter-roll federalization.",[["/confidential_mou/","Open the exhibit"]]],
    ["Document Collection","SAVE Source Records","The four-state settlement and the court’s memorandum opinion, with source PDFs.",[["/infographics/save-four-state-settlement/","Open the records"]]],
    ["Data Visualization","Who Funds the Identity Backbone","The vendor stack and money flows underwriting national identity infrastructure.",[["/funding_flow/","Follow the money"]]],
    ["Evidence Vault","The Dream Machine","Five exhibits on retroactive authorization, the shadow database, and the golden record.",[["/dream_machine/","Enter the vault"]]],
    ["Data Visualization","The National Grid","Query volumes, jurisdiction status, and interstate data flow in an interactive exhibit.",[["/leviathan-grid/","Open the exhibit"]]],
    ["Document Collection","Wiggins v. Iowa Filing","The amended Polk County petition on IPERS risk reporting, benchmarking, and fees.",[["/ipers-wiggins/","Read the filing exhibit"]]],
    ["Data Visualization","The $25,000 Question","IPERS chief investment officer performance pay, drawn from an open-records response.",[["/infographics/ipers-cio-performance-pay/","View the infographic"]]],
    ["Data Visualization","Bird and the RAGA Money Trail","Campaign-finance records tracing out-of-state money into an Iowa attorney general race.",[["/infographics/bird-raga-money-trail/","View the infographic"]]],
  ],
  subjects: [
    ["/alpr-trap/","Surveillance","The ALPR Trap"],
    ["/save_iowa/","Elections and SAVE","The Database They Won’t Name"],
    ["/save_america_act/","Immigration","The Identity Backbone"],
    ["/the-god-machine/","Public Education","The God Machine"],
    ["/iowa-doge-pension-privatize/","Public Finance","Pension Privatization"],
    ["/cross-and-capitol/","State Power","The Cross and the Capitol"],
    ["/alpr-leviathan/","Civil Liberties","The Surveillance Leviathan"],
    ["/voting_rights_ia/","Democratic Governance","From State of the Union to State Statute"],
  ],
  intros: [
    "Major bodies of reporting built from public records, contracts, court filings, and financial disclosures.",
    "Continuing bodies of reporting that follow institutions, contracts, legislation, money, and power over time.",
    "New reporting, document-driven investigations, and continuing accountability coverage from Restoring Democracy’s Promise.",
    "Primary documents, interactive maps, financial records, sourcing dossiers, and public-record collections supporting RDP investigations.",
    "The defining investigation in each area of our coverage.",
  ],
};

// The previous Key Investigations page, reduced to what its two scripts read:
// the square logo and "RDP" text in the home link, a menu that is not inert,
// and the static rows its feed script replaces.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><head><link rel="canonical" href="${PAGE_URL}"><title>${PAGE_TITLE}</title></head><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="Restoring Democracy's Promise home"><span>RDP</span></a>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/about/">About</a></div></nav>
  <ol id="journalism-feed"><li><a href="https://investigations.restoring-democracy.org/p/old" class="desk-row">Old</a></li></ol></body></html>`;

// ── Markup comparison ───────────────────────────────────────────────────────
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
// json: the /latest-investigations.json response (undefined: fetch absent).
function load({ page = pageHtml, code = pageJs, share, clipboard, href = PAGE_URL, json, status = 200, reducedMotion = false, scrollY = 0 } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const location = { href };
  const listeners = {};
  const scrolls = [];
  const selected = [];
  const window = {
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    scrollY,
    scrollTo(options) { scrolls.push(options); },
    location,
    matchMedia: query => ({ matches: reducedMotion && query === '(prefers-reduced-motion: reduce)' }),
    getSelection: () => ({ removeAllRanges() {}, addRange(range) { selected.push(range.node); } }),
  };
  document.createRange = () => ({ selectNodeContents(node) { this.node = node; } });
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) {
    navigator.clipboard = {
      writeText: clipboard,
      readText: async () => { throw new Error('the page must never read the clipboard'); },
    };
  }
  const requests = [];
  const context = { window, document, navigator, setTimeout: fn => timers.push(fn), clearTimeout() {}, console };
  if (json !== undefined) {
    context.fetch = async url => {
      requests.push(url);
      return { ok: status >= 200 && status < 300, json: async () => (typeof json === 'string' ? JSON.parse(json) : json) };
    };
    window.fetch = context.fetch;
  }
  const state = { focused: null };
  const toggle = document.getElementById('mobile-toggle');
  toggle.focus = () => { state.focused = toggle; };
  const pageTitle = document.getElementById('page-title');
  if (pageTitle) pageTitle.focus = options => { state.focused = pageTitle; state.focusOptions = options; };
  const list = document.getElementById('journalism-feed');
  const before = list ? [...list.children] : [];
  vm.runInNewContext(code, context);
  // The back-to-top control's first check waits for the load event.
  (listeners.load || []).forEach(fn => fn());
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
  const settle = () => new Promise(resolve => setTimeout(resolve, 20));
  return {
    document, window, location, click, key, context, state, toggle, menu, selected, settle, list, requests, scrolls,
    link: document.querySelector('nav a[href="/"]'),
    scroll(y) { window.scrollY = y; (listeners.scroll || []).forEach(fn => fn()); },
    untouched: () => before.length === list.children.length && before.every((el, i) => el === list.children[i]),
    revision: () => list.getAttribute('data-feed-revision'),
    rows: () => [...list.querySelectorAll('a.feed-link')].map(a => [a.getAttribute('href'), a.querySelector('time').getAttribute('datetime'), text(a.querySelector('time')), text(a.querySelector('.desk-title'))]),
    status: () => document.getElementById('share-status').textContent,
    feedStatus: () => document.getElementById('feed-status').textContent,
    menuState: () => ({
      open: menu.classList.contains('open'),
      inert: menu.inert === undefined ? menu.hasAttribute('inert') : Boolean(menu.inert),
      hidden: menu.getAttribute('aria-hidden'),
      expanded: toggle.getAttribute('aria-expanded'),
    }),
  };
}

const page = parseHTML(pageHtml).document;
const aiUse = parseHTML(aiUseHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const section = id => page.getElementById(id).closest('section');
// Link text as a reader hears it: decorative arrows are aria-hidden.
const spoken = el => { const c = el.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach(n => n.remove()); return text(c); };
const linkPairs = el => [...el.querySelectorAll('a')].map(a => [a.getAttribute('href'), spoken(a)]);
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'v.']);
const committed = feedJson.revision;
const shift = (rev, seconds) => new Date(Date.parse(rev) + seconds * 1000).toISOString().replace('.000Z', 'Z');
const NEWER = shift(committed, 3 * 3600);
const OLDER = shift(committed, -3 * 3600);
const AP = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const apDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${AP[m - 1]} ${d}, ${y}`; };
function withNewStory(revision) {
  const f = structuredClone(feedJson);
  f.items.unshift({ title: 'A brand-new investigation', link: 'https://investigations.restoring-democracy.org/p/brand-new', date: '2026-12-12', dateLabel: 'Dec 12' });
  if (revision === undefined) delete f.revision; else f.revision = revision;
  return f;
}

// DOM nodes are compared with === inside assert.ok: a failed assert.equal on
// two nodes tries to print the whole document and exhausts memory.
const tests = {
  'the header is the AI Use header, control for control, with Key Investigations current'() {
    const mine = page.querySelector('nav.nav-bar').cloneNode(true);
    const current = [...mine.querySelectorAll('[aria-current]')];
    assert.deepEqual(current.map(a => [a.getAttribute('href'), a.getAttribute('aria-current'), text(a)]),
      [['/journalism/', 'page', 'Key Investigations'], ['/journalism/', 'page', 'Key Investigations']], 'desktop and mobile links marked current');
    current.forEach(a => a.removeAttribute('aria-current'));
    assert.deepEqual(shape(mine), shape(aiUse.querySelector('nav.nav-bar')));
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(aiUse), 'the spacer under the fixed header');
    const skip = doc => shape(doc.querySelector('a.skip-link'));
    assert.deepEqual(skip(page), skip(aiUse), 'the same skip link');
    assert.ok(page.querySelector('body > a.skip-link') === page.body.firstElementChild, 'the skip link comes first');
    assert.ok(page.getElementById('main-content'), 'the skip link has a target');
    const img = page.querySelector('nav a.site-brand img');
    assert.equal(img.getAttribute('src'), '/assets/rdp-wordmark-gold-header-240.png');
    assert.equal(img.getAttribute('width'), '240');
    assert.equal(img.getAttribute('height'), '80');
    assert.doesNotMatch(pageHtml, /Square_logo_transparent|rdp-analytics-logo/, 'no square logo or division wordmark');
  },

  'the whole wordmark is one home link, and the vault shortcut is not on this page'() {
    const links = page.querySelectorAll('nav.nav-bar a.site-brand');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute('href'), '/');
    assert.equal(page.querySelectorAll('.home-brand-shutter, #main-logo').length, 0);
    const t = load();
    const img = t.link.querySelector('img');
    for (let i = 0; i < 6; i++) assert.equal(t.click(img), false, 'quick repeated taps stay plain link activations');
    assert.equal(t.click(t.link, { metaKey: true }), false);
    assert.equal(t.location.href, PAGE_URL);
    assert.doesNotMatch(pageJs, /vault|main-logo/);
    assert.doesNotMatch(pageHtml, /vault\.html/);
  },

  'every rule shared with AI Use is identical, and the directory has no gold, orange or gradients'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(aiUseHtml);
    const shared = [...mine.keys()].filter(key => theirs.has(key));
    for (const key of ['|.site-wordmark', '@media (min-width: 1180px)|.site-wordmark', '|.home-nav > *', '|.home-masthead', '|.home-masthead p',
      '@media (min-width: 768px)|.home-masthead', '|.site-footer', '|.site-footer-link', '|.site-footer :focus-visible', '|.share-toast', '|.share-toast:empty',
      '|.back-to-top', '|.back-to-top:hover', '|main :focus-visible, .back-to-top:focus-visible', '|.share-toast .share-url']) {
      assert.ok(shared.includes(key), `${key} is shared with AI Use`);
    }
    for (const key of shared) {
      if (key.startsWith('@media print|')) continue;
      assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from AI Use`);
    }
    assert.ok(![...mine.keys()].some(key => !key.startsWith('@media print|') && !key.startsWith('@media (prefers-reduced-motion') && /\.nav-bar|\.h-16/.test(key)), 'the header is not restyled');
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    for (const name of [...used].filter(c => /^(inv|flagship|series|desk|vault|subject|archive|footer|site|share)-/.test(c) && !['footer-tooltip', 'site-brand'].includes(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
    for (const legacy of ['section-card', 'inv-card', 'badge', 'hero-section', 'desk-row']) assert.ok(!used.has(legacy), `legacy class ${legacy} is gone`);
    assert.doesNotMatch(pageHtml, /text-transform:\s*capitalize/);
    const own = pageHtml.slice(pageHtml.indexOf('<header class="'), pageHtml.indexOf('</main>'));
    const ownClasses = [...own.matchAll(/class="([^"]*)"/g)].map(m => m[1]).join(' ');
    assert.doesNotMatch(ownClasses, /gradient|brand-gold|brand-orange|shadow|rounded-xl|animate/i, 'no gradients, gold, orange, shadows, cards or animation in the masthead or body');
    assert.doesNotMatch(own, /style="|Journalism Desk/i, 'no inline styles or eyebrow');
    const pageCss = [...pageHtml.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('');
    const directoryCss = pageCss.slice(pageCss.indexOf('.inv-body'), pageCss.indexOf('.share-toast'));
    assert.doesNotMatch(directoryCss, /gradient|box-shadow|#d4af37|#c9a227|orange/i, 'the directory rules use no gradients, shadows, gold or orange');
    assert.match(pageHtml, /@media \(prefers-reduced-motion: reduce\) \{\s*html\.scroll-smooth \{ scroll-behavior: auto; \}/, 'reduced motion turns off smooth scrolling');
    assert.match(pageHtml, /\.inv-body \[id\] \{ scroll-margin-top: 1\.25rem; \}/, 'anchored headings clear the fixed header');
  },

  'title, canonical, robots and social metadata are unchanged; the Markdown version is advertised'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.equal(text(page.querySelector('title')), PAGE_TITLE);
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="twitter:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    assert.equal(meta('meta[property="og:type"]'), 'website');
    assert.equal(meta('meta[name="twitter:card"]'), 'summary_large_image');
    for (const sel of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      assert.equal(meta(sel), 'https://restoring-democracy.org/assets/og/Banner_RDP_Gen3_Gold_Aperture_1536.png', sel);
    }
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      assert.equal(meta(sel), DESCRIPTION, sel);
    }
    assert.equal(page.querySelector('link[rel="alternate"][type="application/rss+xml"]').getAttribute('href'), 'https://investigations.restoring-democracy.org/feed');
    assert.equal(page.querySelector('link[rel="alternate"][type="text/markdown"]').getAttribute('href'), '/journalism/index.md');
    for (const font of ['/assets/fonts/inter-v20-latin-regular.woff2', '/assets/fonts/lora-v37-latin-700.woff2']) {
      assert.ok(page.querySelector(`link[rel="preload"][href="${font}"][as="font"][crossorigin]`), `${font} is preloaded`);
    }
  },

  'structured data: a CollectionPage whose flagship list agrees with the page, published by the homepage organization'() {
    const blocks = [...page.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
    assert.equal(blocks.length, 1);
    const data = blocks[0];
    assert.equal(data['@type'], 'CollectionPage');
    assert.equal(data.name, 'Key Investigations');
    assert.equal(data.url, PAGE_URL);
    assert.equal(data.description, "Flagship investigations, evidence vaults, public records, and continuing accountability reporting from Restoring Democracy's Promise.");
    for (const banned of ['datePublished', 'dateModified', 'aggregateRating', 'review', 'author']) assert.ok(!(banned in data), `no ${banned}`);
    const list = data.mainEntity;
    assert.equal(list['@type'], 'ItemList');
    assert.equal(list.name, 'Flagship Investigations');
    const flagships = [...section('flagship-investigations').querySelectorAll('article.flagship')];
    assert.equal(list.numberOfItems, flagships.length);
    assert.equal(list.itemListElement.length, 7);
    list.itemListElement.forEach((item, i) => {
      assert.equal(item['@type'], 'ListItem');
      assert.equal(item.position, i + 1);
      assert.equal(item.name, text(flagships[i].querySelector('h3')), `item ${i + 1} name`);
      assert.equal(item.url, new URL(flagships[i].querySelector('a').getAttribute('href'), PAGE_URL).href, `item ${i + 1} url is the entry's first link`);
    });
    // Identities: the homepage's organization and website entities.
    const home = [...parseHTML(homeHtml).document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
    const org = home.find(d => d['@type'] === 'NewsMediaOrganization');
    const site = home.find(d => d['@type'] === 'WebSite');
    assert.equal(data.publisher['@id'], org['@id']);
    assert.equal(data.publisher['@type'], org['@type']);
    for (const key of Object.keys(data.publisher)) assert.deepEqual(data.publisher[key], org[key], `publisher.${key} matches the homepage organization`);
    assert.deepEqual(data.publisher.logo, { '@type': 'ImageObject', url: 'https://restoring-democracy.org/assets/Square_logo_green.png', width: 1024, height: 1024 });
    assert.equal(data.isPartOf['@id'], site['@id']);
    for (const key of Object.keys(data.isPartOf)) assert.deepEqual(data.isPartOf[key], site[key], `isPartOf.${key} matches the homepage website`);
  },

  'the masthead is text only, with no date, version or eyebrow'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button, a, time').length, 0);
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(text(h1), 'Key Investigations');
    assert.equal(h1.getAttribute('class'), aiUse.querySelector('header.home-masthead h1').getAttribute('class'));
    const paras = [...masthead.querySelectorAll('p')];
    assert.equal(paras.length, 1);
    assert.equal(text(paras[0]), 'Evidence-driven reporting on democracy, surveillance, state power, and the machinery behind public decisions.');
    assert.equal(paras[0].getAttribute('class'), aiUse.querySelector('header.home-masthead p').getAttribute('class'));
    assert.doesNotMatch(text(masthead), /Effective|Version|Updated/);
  },

  'the five sections keep their ids, order and title-case headings, with no duplicate ids'() {
    const h2s = [...main.querySelectorAll('section > h2')];
    assert.deepEqual(h2s.map(h => [h.id, text(h)]), SECTIONS);
    for (const h of h2s) assert.ok(h.closest('section').getAttribute('aria-labelledby') === h.id);
    const ids = [...page.querySelectorAll('[id]')].map(el => el.id);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'duplicate ids');
    assert.deepEqual(SECTIONS.map(([id]) => text(section(id).querySelector('.inv-intro'))), ORIGINAL.intros, 'section introductions unchanged');
    const headings = [...page.querySelectorAll('header.home-masthead h1, main h2, main h3, main h4')];
    let last = 0;
    for (const h of headings) {
      const level = Number(h.tagName[1]);
      assert.ok(level <= last + 1, `${text(h)} skips a level`);
      last = level;
    }
    for (const h of h2s) {
      text(h).split(/\s+/).forEach((word, i) => assert.ok(!/^[a-z]/.test(word) || (i > 0 && SMALL_WORDS.has(word)), `"${text(h)}": "${word}"`));
    }
  },

  'all seven flagship investigations keep their titles, descriptions and links, in order'() {
    const entries = [...section('flagship-investigations').querySelectorAll('article.flagship')];
    assert.equal(entries.length, 7);
    assert.equal(section('flagship-investigations').querySelectorAll('article.flagship-lead').length, 1);
    assert.ok(entries[0].classList.contains('flagship-lead'), 'The God Machine leads');
    assert.deepEqual(entries.map(el => [text(el.querySelector('h3')), text(el.querySelector('.inv-desc')), linkPairs(el)]), ORIGINAL.flagship);
    assert.doesNotMatch(text(section('flagship-investigations')), /Flagship Investigation\s+The God Machine/, 'no per-entry badge');
  },

  'all six series keep their titles, descriptions and links'() {
    const entries = [...section('investigative-series').querySelectorAll('li.series-item')];
    assert.equal(entries.length, 6);
    assert.deepEqual(entries.map(el => [text(el.querySelector('h3')), text(el.querySelector('.inv-desc')), linkPairs(el)]), ORIGINAL.series);
  },

  'all fourteen exhibits keep their labels, titles, descriptions and links'() {
    const entries = [...section('evidence-vaults').querySelectorAll('article.vault')];
    assert.equal(entries.length, 14);
    assert.deepEqual(entries.map(el => [text(el.querySelector('.inv-kicker')), text(el.querySelector('h3')), text(el.querySelector('.inv-desc')), linkPairs(el)]), ORIGINAL.vaults);
  },

  'all eight subjects keep their labels, titles and destinations'() {
    const links = [...section('browse-by-subject').querySelectorAll('li > a')];
    assert.equal(links.length, 8);
    assert.deepEqual(links.map(a => [a.getAttribute('href'), text(a.querySelector('.inv-kicker')), spoken(a.querySelector('.subject-title'))]), ORIGINAL.subjects);
    for (const a of links) assert.match(text(a), /^[^:]+: /, 'screen readers hear "Subject: title"');
  },

  'link arrows are hidden from assistive technology; new-tab links are the investigations site only'() {
    for (const a of main.querySelectorAll('a.inv-link')) {
      const arrow = a.querySelector('span[aria-hidden="true"]');
      assert.ok(arrow && /[→↗]/.test(arrow.textContent), `${a.getAttribute('href')} has a hidden arrow`);
      const external = a.getAttribute('target') === '_blank';
      assert.equal(arrow.textContent, external ? '↗' : '→');
      if (external) {
        assert.equal(a.getAttribute('rel'), 'noopener noreferrer');
        assert.ok(a.getAttribute('href').startsWith('https://investigations.restoring-democracy.org/p/'));
      } else {
        assert.ok(a.getAttribute('href').startsWith('/'));
      }
    }
  },

  // ── Latest investigations ───────────────────────────────────────────────
  'the six newest stories from the committed feed are in the HTML, with its revision'() {
    const list = page.getElementById('journalism-feed');
    assert.equal(list.tagName, 'OL');
    assert.equal(list.getAttribute('data-feed-revision'), committed);
    const rows = [...list.querySelectorAll('a.feed-link')];
    assert.equal(rows.length, Math.min(6, feedJson.items.length));
    rows.forEach((a, i) => {
      const item = feedJson.items[i];
      assert.equal(a.getAttribute('href'), item.link);
      assert.equal(a.getAttribute('target'), '_blank');
      assert.equal(a.getAttribute('rel'), 'noopener noreferrer');
      assert.equal(a.querySelector('time').getAttribute('datetime'), item.date);
      assert.equal(text(a.querySelector('time')), apDate(item.date));
      assert.equal(text(a.querySelector('.desk-title')), item.title);
    });
    assert.doesNotMatch(text(list), /Jul 19|Trump’s 278,000 Claim/, 'the July fallback rows are gone');
    const archive = section('latest-desk').querySelector('a.archive-link');
    assert.equal(archive.getAttribute('href'), 'https://investigations.restoring-democracy.org/archive', 'the archive, as on the homepage');
    assert.ok(!list.contains(archive), 'the archive link sits outside the generated list');
    assert.ok(page.getElementById('feed-status').getAttribute('role') === 'status');
  },

  async 'the script renders exactly the pre-rendered markup from the same JSON'() {
    const staticRows = load().list.innerHTML.replace(/<!--[\s\S]*?-->/g, '').trim();
    const t = load({ json: feedJson, page: pageHtml.replace(/(<ol id="journalism-feed"[^>]*>)[\s\S]*?(<\/ol>)/, '$1<li class="desk-empty">fallback</li>$2') });
    await t.settle();
    assert.equal(t.list.innerHTML, staticRows.replace(/>\s+</g, '><'));
    assert.deepEqual(t.requests, ['/latest-investigations.json']);
  },

  async 'an unchanged feed leaves the rows untouched and silent'() {
    const t = load({ json: feedJson });
    await t.settle();
    assert.ok(t.untouched());
    assert.equal(t.feedStatus(), '');
    assert.equal(t.revision(), committed);
  },

  async 'an older cached feed, or an equal revision, never replaces newer HTML'() {
    for (const revision of [OLDER, committed]) {
      const t = load({ json: withNewStory(revision) });
      await t.settle();
      assert.ok(t.untouched(), `revision ${revision} replaced the rows`);
      assert.equal(t.revision(), committed);
    }
  },

  async 'a newer feed updates the six rows and announces it'() {
    const t = load({ json: withNewStory(NEWER) });
    await t.settle();
    assert.ok(!t.untouched());
    const rows = t.rows();
    assert.equal(rows.length, 6);
    assert.deepEqual(rows[0], ['https://investigations.restoring-democracy.org/p/brand-new', '2026-12-12', 'Dec. 12, 2026', 'A brand-new investigation']);
    assert.equal(rows[1][0], feedJson.items[0].link);
    assert.equal(t.revision(), NEWER);
    assert.equal(t.feedStatus(), 'Latest investigations updated.');
  },

  async 'a newer revision with identical rows changes no DOM nodes'() {
    const t = load({ json: { ...feedJson, revision: NEWER } });
    await t.settle();
    assert.ok(t.untouched());
    assert.equal(t.revision(), NEWER);
    assert.equal(t.feedStatus(), '');
  },

  async 'missing or malformed revisions never replace the rows'() {
    for (const bad of [undefined, null, '', 'latest', '2026-12-12', '2026-12-12T03:00:00+00:00', '9999-99-99T99:99:99Z', 1794624000000]) {
      const t = load({ json: withNewStory(bad) });
      await t.settle();
      assert.ok(t.untouched(), `JSON revision ${JSON.stringify(bad)} replaced the rows`);
    }
    const page = pageHtml.replace(/ data-feed-revision="[^"]*"/, ' data-feed-revision="garbage"');
    const t = load({ page, json: withNewStory(NEWER) });
    await t.settle();
    assert.ok(t.untouched(), 'a malformed page revision is never overwritten');
  },

  async 'failures keep the last good rows'() {
    for (const [label, opts] of [
      ['HTTP 503', { json: withNewStory(NEWER), status: 503 }],
      ['bad JSON', { json: '{not json' }],
      ['empty items', { json: { revision: NEWER, items: [] } }],
      ['off-site links only', { json: { revision: NEWER, items: [{ title: 'x', link: 'https://example.com/p/x' }] } }],
      ['no fetch()', {}],
    ]) {
      const t = load(opts);
      await t.settle();
      assert.ok(t.untouched(), `${label}: rows changed`);
      assert.equal(t.feedStatus(), '', `${label}: status announced`);
    }
  },

  async 'markup from the feed is escaped'() {
    const evil = { revision: NEWER, items: [{ title: '<img src=x onerror=alert(1)>', link: 'https://investigations.restoring-democracy.org/p/x"y', date: '<b>' }] };
    const t = load({ json: evil });
    await t.settle();
    assert.equal(t.list.querySelectorAll('img, b').length, 0);
    assert.equal(t.list.querySelector('a.feed-link').getAttribute('href'), 'https://investigations.restoring-democracy.org/p/x"y');
  },

  // ── Mixed caches ────────────────────────────────────────────────────────
  'mixed caches: the versioned script for this page, the previous scripts frozen'() {
    for (const [file, sha] of Object.entries(LEGACY)) {
      assert.equal(page.querySelectorAll(`script[src="/assets/js/pages/${file}"]`).length, 0, `${file} is not loaded by this page`);
      assert.equal(crypto.createHash('sha256').update(read('assets', 'js', 'pages', file)).digest('hex'), sha, `${file} is frozen`);
    }
    assert.doesNotMatch(pageHtml, /journalism(-v2|-2)?\.js\?/, 'no query-string cache busting');
  },

  async 'a cached copy of the previous page still works with its scripts and the current JSON'() {
    const menu = load({ page: PREVIOUS_PAGE, code: legacyMenuJs });
    menu.click(menu.toggle);
    assert.equal(menu.toggle.getAttribute('aria-expanded'), 'true');
    const t = load({ page: PREVIOUS_PAGE, code: legacyFeedJs, json: feedJson });
    await t.settle();
    const rows = t.list.querySelectorAll('a.desk-row');
    assert.equal(rows.length, Math.min(6, feedJson.items.length));
    assert.equal(text(rows[0].querySelector('.desk-title')), feedJson.items[0].title);
    assert.equal(t.list.querySelectorAll('a.feed-link').length, 0, 'the previous page keeps its own row markup');
  },

  async 'why the paths differ: the previous feed script would overwrite this page with its own rows'() {
    const t = load({ code: legacyFeedJs, json: feedJson });
    await t.settle();
    assert.equal(t.list.querySelectorAll('a.feed-link').length, 0);
    assert.ok(t.list.querySelectorAll('a.desk-row').length > 0);
  },

  // ── Scripts and controls ────────────────────────────────────────────────
  'scripts: actions.js, the versioned page script and GoatCounter, nothing else'() {
    const srcs = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT, 'https://gc.zgo.at/count.js']);
    const gc = page.querySelector('script[src="https://gc.zgo.at/count.js"]');
    assert.equal(gc.getAttribute('data-goatcounter'), 'https://restoring-democracy.goatcounter.com/count');
    assert.ok(gc.hasAttribute('async'));
    assert.equal(page.querySelectorAll('[data-goatcounter]').length, 1, 'one counter');
    assert.equal(page.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.doesNotMatch(pageHtml, /\son[a-z]+\s*=/i, 'no inline event handlers');
    assert.doesNotMatch(pageHtml, /googletagmanager|gtag\(|google-analytics/i, 'no GA4');
    assert.match(actionsJs, /shareThisPage:\s*function/);
    for (const el of page.querySelectorAll('link[href], img[src], source[srcset]')) {
      const url = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('srcset');
      if (/canonical|alternate/.test(el.getAttribute('rel') || '')) continue;
      assert.ok(url.startsWith('/'), `${url} is same-origin`);
      for (const part of url.split(',').map(s => s.trim().split(/\s+/)[0])) {
        assert.ok(fs.existsSync(path.join(root, part)), `${part} exists`);
      }
    }
    for (const img of page.querySelectorAll('img')) assert.ok(img.getAttribute('width') && img.getAttribute('height'), 'images have dimensions');
    assert.equal(page.querySelector('footer img').getAttribute('loading'), 'lazy');
    assert.equal(page.querySelectorAll('form, iframe').length, 0);
    assert.doesNotMatch(pageJs, /XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|readText/);
    assert.equal((pageJs.match(/fetch\(/g) || []).length, 1, 'one request: the same-origin feed JSON');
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

  'back to top: the AI Use control, shown past 600px, and straight to the top for reduced motion'() {
    assert.equal(page.querySelectorAll('.back-to-top').length, 1, 'one back-to-top control');
    const mine = page.getElementById('back-to-top').cloneNode(true);
    assert.ok(mine.hasAttribute('inert'), 'inert in the HTML, before any script runs');
    // AI Use carries the same inert control since the accessibility pass.
    assert.deepEqual(shape(mine), shape(aiUse.getElementById('back-to-top')), 'the same control as AI Use');
    const btt = t => t.document.getElementById('back-to-top');
    let t = load();
    t.scroll(600);
    assert.equal(btt(t).classList.contains('show'), false);
    t.scroll(601);
    assert.equal(btt(t).classList.contains('show'), true);
    t.click(btt(t));
    assert.deepEqual(JSON.parse(JSON.stringify(t.scrolls.at(-1))), { top: 0, behavior: 'smooth' });
    t = load({ reducedMotion: true });
    t.click(btt(t));
    assert.deepEqual(JSON.parse(JSON.stringify(t.scrolls.at(-1))), { top: 0, behavior: 'auto' });
  },

  'back to top: hidden means inert; activating it moves focus to the page title'() {
    const title = page.getElementById('page-title');
    assert.ok(title === page.querySelector('header.home-masthead h1'), 'the focus target is the masthead H1');
    assert.equal(title.getAttribute('tabindex'), '-1', 'focusable by script, not a tab stop');
    assert.match(pageHtml, /#page-title:focus \{ outline: none; \}/);
    assert.match(pageHtml, /#page-title:focus-visible \{ outline: 2px solid #E4D5B9;/, 'keyboard users see where focus went');
    const t = load();
    const btn = t.document.getElementById('back-to-top');
    assert.ok(btn.hasAttribute('inert'), 'inert at the top of the page');
    t.scroll(601);
    assert.ok(!btn.hasAttribute('inert'), 'operable once shown');
    t.scroll(600);
    assert.ok(btn.hasAttribute('inert'), 'inert again once hidden');
    t.scroll(5000);
    t.click(btn);
    assert.ok(t.state.focused === t.document.getElementById('page-title'), 'focus moves to the page title');
    assert.equal(t.state.focusOptions.preventScroll, true, 'without jumping ahead of the smooth scroll');
    assert.deepEqual(JSON.parse(JSON.stringify(t.scrolls.at(-1))), { top: 0, behavior: 'smooth' });
    t.scroll(0);
    assert.ok(btn.hasAttribute('inert'), 'the button leaves the tab order once the page is back at the top');
    // A page that opens already scrolled (reload, or a link to a section) shows the control at once.
    const deep = load({ scrollY: 2400 });
    const deepBtn = deep.document.getElementById('back-to-top');
    assert.ok(deepBtn.classList.contains('show') && !deepBtn.hasAttribute('inert'));
  },

  async 'sharing passes on the canonical address only'() {
    const shared = [];
    let t = load({ href: `${PAGE_URL}?ref=x#evidence-vaults`, share: async data => { shared.push(data); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(JSON.parse(JSON.stringify(shared)), [{ title: PAGE_TITLE, url: PAGE_URL }]);
    assert.equal(t.status(), 'Shared successfully.');
    const copied = [];
    t = load({ href: `${PAGE_URL}#latest-desk`, clipboard: async url => { copied.push(url); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    t = load({ share: async () => { throw abort; }, clipboard: async () => { throw new Error('should not copy after a cancel'); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), '', 'a cancelled share says nothing');
    t = load({ href: `${PAGE_URL}?utm=1#browse-by-subject` });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), `Sharing is not available here. Copy this link: ${PAGE_URL}`);
    assert.equal(t.selected.length, 1);
  },

  'without JavaScript: every destination is a plain link, and the footer reaches the institutional pages'() {
    const footerLinks = [...page.querySelectorAll('footer a')].map(a => a.getAttribute('href'));
    for (const href of ['/about/', '/team/', '/analytics/', '/corrections/', '/ai-use/', '/privacy-policy/', '/security-policy/', '/secure-tips/', '/#standards',
      'https://investigations.restoring-democracy.org/archive', 'https://investigations.restoring-democracy.org/subscribe', 'mailto:press@restoring-democracy.org']) {
      assert.ok(footerLinks.includes(href), `footer links ${href}`);
    }
    const current = page.querySelectorAll('footer [aria-current]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute('href'), '/journalism/');
    assert.match(pageHtml, /<!--email_off--><a href="mailto:press@restoring-democracy\.org"[^>]*>press@restoring-democracy\.org<\/a><!--\/email_off-->/);
    assert.equal(require('./build_footer.js').applyFooter(pageHtml, '/journalism/'), pageHtml, 'the shared footer, generated by npm run build:footer');
    assert.equal(main.querySelectorAll('button, [hidden], details, template, noscript').length, 0, 'nothing in the directory depends on a control');
    // Every destination the page had before is still a link on the page.
    const hrefs = new Set([...page.querySelectorAll('main a')].map(a => a.getAttribute('href')));
    const before = [...ORIGINAL.flagship, ...ORIGINAL.series].flatMap(([, , links]) => links.map(([h]) => h))
      .concat(ORIGINAL.vaults.flatMap(([, , , links]) => links.map(([h]) => h)), ORIGINAL.subjects.map(([h]) => h));
    for (const href of before) assert.ok(hrefs.has(href), `${href} is still linked`);
  },

  // ── Markdown companion ──────────────────────────────────────────────────
  'the Markdown companion carries the directory and current reporting, with absolute links and no interface text'() {
    assert.ok(markdown.startsWith(`---\ntitle: "${PAGE_TITLE}"\ndescription: "${DESCRIPTION}"\ncanonical: "${PAGE_URL}"\n---`));
    assert.ok(markdown.includes('# Key Investigations'));
    for (const [, title] of SECTIONS) assert.ok(markdown.includes(`## ${title}`), title);
    for (const [title, desc, links] of [...ORIGINAL.flagship, ...ORIGINAL.series]) {
      assert.ok(markdown.includes(`### ${title}`), title);
      assert.ok(markdown.includes(desc), desc);
      for (const [href, label] of links) assert.ok(markdown.includes(`[${label}](${new URL(href, PAGE_URL).href})`), `${label} ${href}`);
    }
    for (const [, title, desc, links] of ORIGINAL.vaults) {
      assert.ok(markdown.includes(`### ${title}`) && markdown.includes(desc), title);
      for (const [href, label] of links) assert.ok(markdown.includes(`[${label}](${new URL(href, PAGE_URL).href})`), `${label} ${href}`);
    }
    for (const [href, subject, title] of ORIGINAL.subjects) assert.ok(markdown.includes(`[${subject}: ${title}](${new URL(href, PAGE_URL).href})`), title);
    for (const item of feedJson.items.slice(0, 6)) assert.ok(markdown.includes(`[${apDate(item.date)} — ${item.title}](${item.link})`), item.title);
    assert.ok(markdown.includes('[Browse all investigations](https://investigations.restoring-democracy.org/archive)'));
    assert.doesNotMatch(markdown, /\]\(\//, 'no relative links');
    assert.doesNotMatch(markdown, /Skip to main content|Share this page|Back to top|Subscribe|Quantifying the Truth|webmaster@|→|↗/i);
    assert.match(read('scripts', 'build_markdown.js'), /'\/journalism\/', '\/security-policy\/'\]/, 'the builder lists this page');
    assert.match(read('scripts', 'build_markdown.js'), /feedOnly \? \['\/', '\/journalism\/'\]/, 'the scheduled feed run refreshes this page too');
    assert.match(read('_headers'), /\/journalism\/index\.md\n  Content-Type: text\/markdown; charset=utf-8\n  Link: <https:\/\/restoring-democracy\.org\/journalism\/>; rel="canonical"\n  Content-Signal: ai-train=no, search=yes, ai-input=yes/);
    const workflow = read('.github', 'workflows', 'latest-investigations.yml');
    assert.match(workflow, /npm run build:markdown -- --feed/);
    assert.match(workflow, /git add latest-investigations\.json index\.html index\.md journalism\/index\.html journalism\/index\.md/);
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
