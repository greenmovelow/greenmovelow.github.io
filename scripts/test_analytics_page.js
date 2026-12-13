// Regression tests for the RDP Analytics page's header, reading surface and
// page script.
//
// /analytics/ carries the homepage's header and the About page's reading
// surface: the same markup, and the same rules in its own inline <style> (the
// stylesheet is cached separately from the HTML, so the page ships what it
// needs). It has one branding exception: the header wordmark is the RDP
// Analytics mark. These tests compare the committed analytics/index.html with
// the committed index.html and about/index.html, and run the real
// /assets/js/pages/analytics-v3.js against the page:
//   1. The header markup matches the homepage's, control for control. The
//      only differences allowed are the wordmark, the homepage-relative
//      Standards link (/#standards), aria-current on Analytics, and a closed
//      mobile menu that is inert.
//   2. The header and masthead rules match the homepage's, and the footer,
//      reading-surface, share and focus rules match the About page's. The
//      wordmark fits inside the header row, which keeps its height.
//   3. The Analytics wordmark appears once, in the header, from the small
//      header files; the masthead is text only, with a real text H1.
//   4. The title, canonical, social titles and structured data are intact,
//      and RDP Analytics stays a division of the publication.
//   5. The page says what was approved: the masthead wording, every existing
//      body sentence, the four exhibit links, the CTMV definition and the
//      methodological caveats.
//   6. The whole wordmark is one link to the homepage. The five-activation
//      shortcut belongs to the homepage alone.
//   7. The mobile menu: the hamburger opens and closes it, Escape closes it
//      and returns focus to the toggle, and while closed it is inert and
//      hidden from assistive technology.
//   8. The header share controls work: native share, clipboard fallback,
//      and a status message in a polite live region.
//   9. Mixed caches: HTML and JavaScript are cached separately, so the page
//      loads its script from a versioned path (analytics-v3.js) and the
//      previous script stays, frozen, at its old path (analytics.js) for
//      cached copies of the previous page.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:analytics
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('analytics', 'index.html');
const homeHtml = read('index.html');
const aboutHtml = read('about', 'index.html');
const PAGE_URL = 'https://restoring-democracy.org/analytics/';
const PAGE_TITLE = "RDP Analytics | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/analytics-v3.js';
const pageJs = read('assets', 'js', 'pages', 'analytics-v3.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/analytics-v2.js';
const PREV_SHA256 = '4e9708d78f36083597b0cfd3dc1c9108202b3c61ffde38779d5c765ae53bad7a';
const prevJs = read('assets', 'js', 'pages', 'analytics-v2.js');
// The script that shipped with the previous Analytics page. Frozen: browsers
// and the CDN can hold that page for hours after a deploy, and it asks for
// this path.
const LEGACY_SCRIPT = '/assets/js/pages/analytics.js';
const LEGACY_SHA256 = '3378d144efc07946c112b7a48ceca85a7e0796d48eebead7425462ef6edb1703';
const legacyJs = read('assets', 'js', 'pages', 'analytics.js');
const actionsJs = read('assets', 'js', 'actions.js');

const WORDMARK = '/assets/rdp-analytics-wordmark-gold-header';
const LINK_NAME = "RDP Analytics, Restoring Democracy's Promise home";

// The Analytics page as it was before: the square logo and "RDP" text inside
// the home link, share controls in the header, an inert closed menu, and no
// status line or back-to-top control. It loads the legacy script path.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="Restoring Democracy's Promise home"><span>RDP</span></a>
  <button data-action="shareThisPage"></button>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu" inert aria-hidden="true"><a href="/analytics/">Analytics</a></div></nav></body></html>`;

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
function load({ page = pageHtml, code = pageJs, share, clipboard } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const location = { href: PAGE_URL };
  const prompts = [];
  const window = { addEventListener() {}, scrollY: 0, scrollTo() {}, location, prompt: (...args) => { prompts.push(args); } };
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) navigator.clipboard = { writeText: clipboard };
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
  return {
    document, location, click, key, context, state, prompts, toggle, menu,
    link: document.querySelector('nav a[href="/"]'),
    status: () => document.getElementById('share-status').textContent,
    // The menu's state as assistive technology and the keyboard meet it.
    menuState: () => ({
      open: menu.classList.contains('open'),
      inert: menu.inert === undefined ? menu.hasAttribute('inert') : Boolean(menu.inert),
      hidden: menu.getAttribute('aria-hidden'),
      expanded: toggle.getAttribute('aria-expanded'),
    }),
    // Runs pending timers, such as the delay that clears the share message.
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const page = parseHTML(pageHtml).document;
const home = parseHTML(homeHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const sectionOf = id => page.getElementById(id).closest('section');
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };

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
    assert.equal(current.length, 2, 'Analytics is marked current in the desktop nav and in the mobile menu');
    for (const el of current) {
      assert.equal(el.getAttribute('aria-current'), 'page');
      assert.equal(el.getAttribute('href'), '/analytics/');
      el.removeAttribute('aria-current');
    }
    const standards = homeNav.querySelectorAll('a[href="#standards"]');
    assert.equal(standards.length, 2, 'the homepage links to its own Standards section twice');
    for (const el of standards) el.setAttribute('href', '/#standards');
    // The closed mobile menu is inert here, as it was on this page before.
    const menu = pageNav.querySelector('#mobile-menu');
    assert.ok(menu.hasAttribute('inert'));
    assert.equal(menu.getAttribute('aria-hidden'), 'true');
    menu.removeAttribute('inert');
    menu.removeAttribute('aria-hidden');
    // The wordmark: this page's own mark as one home link, where the homepage
    // has its two controls. Each is the first item in the header row and is
    // taken out before the rest is compared.
    const mine = pageNav.querySelector('a.site-brand');
    const theirs = homeNav.querySelector('div.home-brand');
    const classes = el => el.getAttribute('class').split(/\s+/).filter(c => !/^(site|home)-brand$/.test(c)).sort();
    assert.deepEqual(classes(mine), classes(theirs), 'the same layout classes on the mark');
    assert.equal(mine.previousElementSibling, null);
    assert.equal(theirs.previousElementSibling, null);
    mine.remove();
    theirs.remove();
    assert.deepEqual(shape(pageNav), shape(homeNav));
  },

  'the spacer under the fixed header matches the homepage'() {
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(home));
    assert.equal(spacer(page).attrs.class, 'h-16 lg:h-[68px]');
  },

  'the header and masthead rules match the homepage, and the wordmark fits the header row'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(homeHtml);
    const shared = key => /\.home-(nav|masthead)/.test(key);
    const pick = rules => Object.fromEntries([...rules].filter(([key]) => shared(key)).sort());
    assert.ok(Object.keys(pick(theirs)).length >= 6, 'the homepage still defines its header rules inline');
    assert.deepEqual(pick(mine), pick(theirs));
    assert.ok(![...mine.keys()].some(key => /\.home-(brand|wordmark)|\.site-wordmark/.test(key)), 'no other wordmark rules on this page');
    // The row is h-16 (4rem) and, from 1024px, 68px (4.25rem). The mark is
    // 3.5rem high, and 3.0625rem (49px) from 1024px to 1279px so the full nav
    // keeps its place beside it. The row itself is never resized.
    const wordmark = [...mine].filter(([key]) => key.includes('.analytics-wordmark'));
    assert.deepEqual(wordmark, [
      ['|.analytics-wordmark', 'display: block; height: 3.5rem; width: auto; max-width: none;'],
      ['@media (min-width: 1024px) and (max-width: 1279.98px)|.analytics-wordmark', 'height: 3.0625rem;'],
    ]);
    assert.ok(3.5 < 4 && 3.0625 < 4.25);
    assert.ok(![...mine.keys()].some(key => /\.nav-bar|\.h-16/.test(key)), 'the page does not restyle the header bar or its row');
  },

  'the footer, reading-surface, share and focus rules match the About page'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(aboutHtml);
    // Every rule this page borrows, under About's own selector. Rules whose
    // selector names an .analytics-* class are this page's own.
    const borrowed = [...mine.keys()].filter(key =>
      !/\.analytics-/.test(key) && /\.about-|\.footer-|\.home-footer|\.share-toast|\.back-to-top|:focus-visible/.test(key));
    assert.ok(borrowed.length >= 20, `expected the shared rules to be present, found ${borrowed.length}`);
    for (const key of borrowed) {
      assert.ok(theirs.has(key), `"${key}" is not an About rule; give Analytics-only rules an .analytics-* selector`);
      assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from the About page`);
    }
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    // The deployed stylesheet has none of these classes (apart from the shared
    // footer tooltip), so each one used in the markup needs its rule here.
    for (const name of [...used].filter(c => /^(about|analytics|footer)-/.test(c) && c !== 'footer-tooltip')) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
  },

  'the page loads the action dispatcher, its own script, and no homepage feed code'() {
    const srcs = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT, 'https://gc.zgo.at/count.js']);
    assert.ok(page.querySelector('script[src="/assets/js/actions.js"]').hasAttribute('defer'));
    assert.equal(page.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.match(actionsJs, /shareThisPage:\s*function/, 'shareThisPage is a registered action');
  },

  'the header carries the RDP Analytics wordmark, from the small header files'() {
    const imgs = [...page.querySelectorAll('nav.nav-bar img')];
    assert.equal(imgs.length, 1, 'one image in the header');
    const img = imgs[0];
    assert.equal(img.getAttribute('src'), `${WORDMARK}-320.png`);
    assert.equal(img.getAttribute('class'), 'analytics-wordmark');
    assert.equal(img.getAttribute('alt'), LINK_NAME);
    // 320x112 is 20:7, the proportions of the artwork in the original file.
    assert.equal(img.getAttribute('width'), '320');
    assert.equal(img.getAttribute('height'), '112');
    assert.equal(img.hasAttribute('loading'), false, 'the header mark is not lazy-loaded');
    const source = img.closest('picture').querySelector('source');
    assert.equal(source.getAttribute('type'), 'image/webp');
    assert.equal(source.getAttribute('srcset'), `${WORDMARK}-320.webp 320w, ${WORDMARK}-480.webp 480w`);
    assert.equal(source.getAttribute('sizes'), '(min-width:1280px) 160px, (min-width:1024px) 140px, 160px');
    // The files exist, and the PNG is the size the markup declares.
    const png = fs.readFileSync(path.join(root, `${WORDMARK}-320.png`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [320, 112]);
    for (const file of [`${WORDMARK}-320.webp`, `${WORDMARK}-480.webp`]) {
      const size = fs.statSync(path.join(root, file)).size;
      assert.ok(size > 2000 && size < 40000, `${file} is ${size} bytes; the header mark should stay a small file`);
    }
    // Nothing on the page asks for the 1200px hero artwork any more, and the
    // original files are still in the repository.
    assert.doesNotMatch(pageHtml, /(?:src|href|srcset)="[^"]*rdp-analytics-logo-/, 'nothing loads the full-size logo files');
    assert.doesNotMatch(pageHtml, /rel="preload"[^>]*as="image"/, 'no image preload');
    for (const file of ['rdp-analytics-logo-600.webp', 'rdp-analytics-logo-1200.webp', 'rdp-analytics-logo-1200.png']) {
      assert.ok(fs.existsSync(path.join(root, 'assets', file)), `${file} stays in the repository`);
    }
  },

  'the masthead is text only, with a real text H1, and the wordmark is not repeated'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button').length, 0);
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(h1.children.length, 0, 'the H1 holds text, not an image');
    assert.equal(text(h1), 'RDP Analytics');
    assert.equal(h1.getAttribute('class'), home.querySelector('header.home-masthead h1').getAttribute('class'));
    assert.equal(main.querySelectorAll('img, picture').length, 0);
    const wordmarks = [...page.querySelectorAll('img')].filter(img => /analytics/.test(img.getAttribute('src')));
    assert.equal(wordmarks.length, 1, 'the Analytics wordmark appears once on the page');
    // The footer keeps the parent publication's mark.
    const footerImgs = [...page.querySelectorAll('footer img')];
    assert.equal(footerImgs.length, 1);
    assert.match(footerImgs[0].getAttribute('src'), /Banner_RDP_Gen3_Gold_Aperture_Clear/);
    assert.equal(footerImgs[0].getAttribute('alt'), "Restoring Democracy's Promise logo");
    assert.doesNotMatch(pageHtml, /Square_logo_transparent/, 'the old square logo is gone from the page');
  },

  'the title, canonical, social titles and structured data are intact'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.equal(page.querySelector('title').textContent, PAGE_TITLE);
    assert.ok(pageHtml.includes(`<title>${PAGE_TITLE}</title>`));
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    const description = "RDP Analytics, the research and methods division of Restoring Democracy's Promise, builds data models, network maps and statistical analyses for public-interest reporting.";
    assert.equal(meta('meta[name="description"]'), description);
    assert.equal(meta('meta[property="og:description"]'), description);
    assert.equal(meta('meta[property="og:image"]'), 'https://restoring-democracy.org/assets/og/RDP_Analytics_OG.jpg');
    const graph = JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    assert.equal(graph.length, 2);
    // RDP Analytics stays a division of the publication: one node of its own,
    // pointing at the publication as parent and publisher.
    const division = graph.find(node => node['@id'] === `${PAGE_URL}#organization`);
    const webpage = graph.find(node => node['@type'] === 'WebPage');
    assert.equal(division['@type'], 'ResearchOrganization');
    assert.equal(division.name, 'RDP Analytics');
    assert.deepEqual(division.parentOrganization, { '@id': 'https://restoring-democracy.org/#organization' });
    assert.deepEqual(division.founder, { '@id': 'https://restoring-democracy.org/team/#timothy-c-tucker' });
    assert.equal(webpage['@id'], `${PAGE_URL}#webpage`);
    assert.equal(webpage.name, 'RDP Analytics | Research & Methods Division');
    assert.deepEqual(webpage.about, { '@id': `${PAGE_URL}#organization` });
    assert.deepEqual(webpage.publisher, { '@id': 'https://restoring-democracy.org/#organization' });
  },

  'the masthead and headings read as approved'() {
    const intro = [...page.querySelectorAll('header.home-masthead p')].map(text);
    assert.deepEqual(intro, [
      'The research and methods division of Restoring Democracy’s Promise.',
      'We develop data models, network maps and statistical analyses to support investigative journalism, examine public records and test competing explanations.',
    ]);
    assert.deepEqual([...main.querySelectorAll('h2')].map(text),
      ['How we work', 'Methods and published work', 'Working with RDP Analytics', 'Contact']);
    assert.deepEqual([...main.querySelectorAll('h3')].map(text),
      ['Documenting institutional breakdowns', 'Network analysis and CTMV']);
    // Heading levels never skip: h1, then h2 sections, h3 only inside them.
    const levels = [...page.querySelectorAll('h1, h2, h3, h4, h5, h6')].map(h => Number(h.tagName[1]));
    assert.equal(levels[0], 1);
    levels.reduce((prev, level) => { assert.ok(level <= prev + 1, `heading level jumps from ${prev} to ${level}`); return level; });
    assert.equal(page.querySelectorAll('h4, h5, h6').length, 0);
  },

  'the section ids and deep links are preserved'() {
    for (const id of ['main-content', 'methods-principle', 'methods-and-work', 'working-with-us', 'contact', 'contact-heading']) {
      assert.equal(page.querySelectorAll(`#${id}`).length, 1, `#${id}`);
    }
    assert.equal(page.getElementById('contact').tagName, 'SECTION');
    for (const section of main.querySelectorAll('section')) {
      const label = page.getElementById(section.getAttribute('aria-labelledby'));
      assert.ok(label && label.tagName === 'H2' && section.contains(label));
    }
    assert.equal(main.querySelectorAll('section').length, 4);
  },

  'how we work keeps its language and the corrections-policy link'() {
    const paragraphs = [...sectionOf('methods-principle').querySelectorAll('p')].map(text);
    assert.deepEqual(paragraphs, [
      // The first sentence carries over the previous introduction's closing
      // point; the rest is the section as it was.
      'We use these methods to document what the evidence establishes. '
      + 'Our analyses start with primary records: statutes, contracts, filings and procurement data. We build them to be auditable, adversarially tested, and reproducible. We document assumptions and explain our methods, recognizing that source protections and the availability of underlying records can limit independent replication. Datasets, charts and code are covered by our corrections policy.',
    ]);
    const links = sectionOf('methods-principle').querySelectorAll('a');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute('href'), '/corrections/');
    assert.equal(text(links[0]), 'corrections policy');
  },

  'the methods keep the CTMV definition and every caveat'() {
    const methods = [...sectionOf('methods-and-work').querySelectorAll('.analytics-method')];
    assert.equal(methods.length, 2);
    const paragraphs = methods.map(m => [...m.querySelectorAll('p')].map(text));
    assert.deepEqual(paragraphs, [
      ['RDP examined gaps in federal oversight during the 2025 government shutdown and produced two analytical exhibits. These are retrospective studies of the shutdown and its institutional context; modeling assumptions and interpretations should be distinguished from directly documented events.'],
      ['Comparative Theory & Model Validation (CTMV) means testing competing explanations against the documentary record, including whether organizations operate independently or show evidence of common relationships. Our published Pincer exhibits map connections across organizations, policies and financing. A shared connection by itself does not establish coordination.'],
    ]);
  },

  'all four published exhibits are linked, two under each method'() {
    const exhibits = [...sectionOf('methods-and-work').querySelectorAll('.analytics-method')].map(m =>
      [...m.querySelectorAll('ul.analytics-exhibits > li > a')].map(a => {
        // The arrow is decoration: hidden from assistive technology, so the
        // link's name is the exhibit's title.
        const arrow = a.querySelector('span[aria-hidden="true"]');
        assert.ok(arrow, 'each exhibit link carries a decorative arrow');
        const name = a.cloneNode(true);
        name.querySelector('span').remove();
        assert.equal(a.hasAttribute('target'), false);
        return [text(name), a.getAttribute('href')];
      }));
    assert.deepEqual(exhibits, [
      [['Oversight vacuum analysis', '/shutdown-analysis/'], ['Shutdown accountability model', '/shutdown-accountability/']],
      [['Pincer network map', '/pincer-dataviz/'], ['Financial Superhighway exhibit', '/pincer-financial/']],
    ]);
    for (const [, href] of exhibits.flat()) {
      assert.ok(fs.existsSync(path.join(root, href, 'index.html')), `${href} exists in the repository`);
    }
  },

  'working with RDP Analytics keeps its audiences and its qualification'() {
    const paragraphs = [...sectionOf('working-with-us').querySelectorAll('p')].map(text);
    assert.deepEqual(paragraphs, [
      // The first sentence carries over the previous introduction's point
      // about supporting outside work; the rest is the section as it was.
      'RDP Analytics also supports work beyond our own reporting. '
      + 'We welcome inquiries from journalists, researchers and public-interest organizations investigating public records, policy systems and networked power. Tell us what you are examining, and we can discuss whether and how to collaborate. This is not a standing research service or a tiered access program.',
    ]);
    assert.doesNotMatch(text(main), /\b(pricing|paid|fee|subscription tier|guarantee|consult)/i);
  },

  'contact keeps the form, the nonprofit qualification and the Team link'() {
    const section = page.getElementById('contact');
    assert.deepEqual([...section.querySelectorAll('p')].map(text), [
      'For collaboration, media or research inquiries, use our contact form.',
      "Restoring Democracy's Promise is exploring nonprofit status and is seeking founding board members. Learn more on our Team page.",
    ]);
    assert.deepEqual([...section.querySelectorAll('a')].map(a => [text(a), a.getAttribute('href')]), [
      ['use our contact form', 'https://tally.so/r/yPDJy6'],
      ['Learn more on our Team page', '/team/'],
    ]);
    assert.deepEqual([...main.querySelectorAll('a')].map(a => a.getAttribute('href')), [
      '/corrections/', '/shutdown-analysis/', '/shutdown-accountability/', '/pincer-dataviz/', '/pincer-financial/',
      'https://tally.so/r/yPDJy6', '/team/',
    ]);
  },

  'the footer keeps this page\'s destinations'() {
    assert.deepEqual([...page.querySelectorAll('footer a')].map(a => a.getAttribute('href')), [
      'https://investigations.restoring-democracy.org', '/journalism/', 'https://investigations.restoring-democracy.org/feed',
      '/about/', '/team/', '/analytics/', '/corrections/', '/ai-use/', '/privacy-policy/', '/security-policy/',
      'tel:+17542936975', 'mailto:webmaster@restoring-democracy.org', '/secure-tips/',
      'https://investigations.restoring-democracy.org', 'https://investigations.restoring-democracy.org/feed', '/privacy-policy/',
    ]);
    const footer = text(page.querySelector('footer'));
    for (const line of ['Quantifying the Truth', 'Engineering Precision Journalism', '© 2023–2026 Restoring Democracy\'s Promise. All rights reserved.']) {
      assert.ok(footer.includes(line), line);
    }
  },

  'content is visible without JavaScript, with a skip link to the main landmark'() {
    assert.equal(page.querySelectorAll('.reveal, .hero-enter, .hero-rise, .hero-section').length, 0);
    const skip = page.querySelector('body > a.skip-link');
    assert.equal(skip.getAttribute('href'), '#main-content');
    assert.equal(page.querySelectorAll('main#main-content').length, 1);
    assert.equal(main.getAttribute('tabindex'), '-1', 'the skip link can move focus to the main landmark');
  },

  'same-page fragment links resolve, and Standards points at the homepage'() {
    for (const a of page.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      assert.ok(id && page.getElementById(id), `#${id} must exist on the Analytics page`);
    }
    assert.equal(page.querySelectorAll('a[href="#standards"]').length, 0);
    assert.equal(page.querySelectorAll('a[href="/#standards"]').length, 2);
    assert.ok(home.getElementById('standards'), 'the homepage still has the section the link targets');
  },

  'the whole wordmark is one home link, with no shutter button'() {
    const { document, link } = load();
    assert.equal(document.querySelectorAll('nav a[href="/"]').length, 1);
    assert.ok(link.classList.contains('site-brand'));
    assert.equal(link.querySelectorAll('img').length, 1);
    // The link's name comes from the image: it contains the lettering a
    // reader sees ("RDP Analytics") and says where the link goes.
    assert.equal(link.querySelector('img').getAttribute('alt'), LINK_NAME);
    assert.equal(link.hasAttribute('aria-label'), false);
    assert.equal(text(link), '');
    assert.equal(document.getElementById('main-logo'), null, 'no shutter control on this page');
    assert.equal(link.querySelectorAll('button').length, 0);
    assert.equal(link.parentElement.querySelectorAll(':scope > button:not(#mobile-toggle)').length, 0);
  },

  'nothing cancels a tap on the wordmark, and no number of taps opens the vault'() {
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
    assert.doesNotMatch(pageHtml, /vault\.html|id="main-logo"/);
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
    assert.equal(t.state.focused, null, 'Escape with the menu closed does nothing');
    t.click(t.toggle);
    t.key('Tab');
    assert.deepEqual(t.menuState(), OPEN, 'other keys leave the menu alone');
    t.key('Escape');
    assert.deepEqual(t.menuState(), CLOSED);
    assert.equal(t.state.focused, t.toggle);
  },

  'the header has two share controls and the page one status region'() {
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

  async 'share uses the native share sheet, with this page\'s title, text and URL'() {
    const shared = [];
    const t = load({ share: async data => { shared.push({ ...data }); } });
    assert.equal(typeof t.context.shareThisPage, 'function', 'analytics-v3.js defines the action as a global');
    await t.context.shareThisPage();
    assert.deepEqual(shared, [{
      title: PAGE_TITLE,
      text: "RDP Analytics, the research and methods division of Restoring Democracy's Promise",
      url: PAGE_URL,
    }]);
    assert.equal(t.status(), 'Shared successfully.');
    t.pause();
    assert.equal(t.status(), '', 'the message clears itself');
    assert.doesNotMatch(pageJs, /editorial team|\/about\/|\/team\//i, 'nothing from another page\'s script was carried in');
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
      assert.deepEqual(copied, [PAGE_URL]);
      assert.equal(t.status(), 'Link copied to clipboard.');
    }
  },

  async 'share reports when neither route works, without a blocking prompt'() {
    for (const clipboard of [undefined, async () => { throw new Error('denied'); }]) {
      const t = load({ clipboard });
      await t.context.shareThisPage();
      assert.equal(t.status(), 'Unable to share right now. You can copy the URL from your browser bar.');
      assert.equal(t.prompts.length, 0);
    }
  },

  'the page loads only the versioned script, never the legacy path'() {
    assert.equal(page.querySelectorAll(`script[src="${PAGE_SCRIPT}"]`).length, 1);
    assert.equal(page.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.ok(!pageHtml.includes(`${LEGACY_SCRIPT}"`), 'no reference to the legacy path anywhere in the page');
    assert.doesNotMatch(PAGE_SCRIPT, /\?/, 'versioned by filename: no reliance on query strings reaching the cache key');
  },

  'the previous script is still served, unchanged, at its old path'() {
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256,
      `${LEGACY_SCRIPT} is frozen for cached copies of the previous Analytics page; put new behaviour in a new versioned file`);
    assert.notEqual(legacyJs, pageJs);
  },

  async 'why the paths differ: the previous script cannot run the new page\'s controls'() {
    // Had the new page kept the old path, a cached copy of the previous
    // script would run against it: the menu works, but sharing never reports
    // its outcome in the status line and the back-to-top button never appears.
    const copied = [];
    const t = load({ code: legacyJs, clipboard: async url => { copied.push(url); } });
    await t.context.shareThisPage();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), '', 'the legacy script copies the link but says nothing');
    assert.doesNotMatch(legacyJs, /back-to-top|share-status/);
  },

  async 'a cached copy of the previous Analytics page still works with the script it loads'() {
    const copied = [];
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs, clipboard: async url => { copied.push(url); } });
    assert.deepEqual(t.menuState(), CLOSED);
    t.click(t.toggle);
    assert.deepEqual(t.menuState(), OPEN);
    t.key('Escape');
    assert.deepEqual(t.menuState(), CLOSED);
    assert.equal(t.state.focused, t.toggle);
    await t.context.shareThisPage();
    assert.deepEqual(copied, [PAGE_URL]);
    // There the logo and the RDP text sit inside the home link, and the
    // script has no handler on them.
    assert.equal(t.click(t.link.querySelector('img')), false);
    assert.equal(t.click(t.link.querySelector('span')), false);
    assert.equal(t.location.href, PAGE_URL);
  },

  'the page loads the counter once and neither script reports anything to it'() {
    const tags = [...pageHtml.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]);
    const counters = tags.filter(tag => /goatcounter|gc\.zgo\.at/i.test(tag));
    assert.equal(counters.length, 1);
    assert.match(counters[0], /data-goatcounter="https:\/\/restoring-democracy\.goatcounter\.com\/count"/);
    assert.match(counters[0], /src="https:\/\/gc\.zgo\.at\/count\.js"/);
    assert.doesNotMatch(pageJs, /goatcounter|sendBeacon|fetch\(|XMLHttpRequest/i, 'no tracking was added to the Analytics page script');
    assert.doesNotMatch(legacyJs, /goatcounter/i);
    // No third-party origin on the page other than the existing counter.
    const external = [...pageHtml.matchAll(/<(?:script|link|img|source|iframe)\b[^>]*(?:src|href|srcset)="(https?:\/\/[^"]+)"/gi)].map(m => new URL(m[1]).host);
    assert.deepEqual([...new Set(external)].sort(), ['gc.zgo.at', 'restoring-democracy.org']);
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
