// Regression tests for the Contribute & Collaborate page (/contribute/).
//
// /contribute/ carries the homepage's header and the About page's reading
// surface: the same markup, and the same rules in its own inline <style>
// (the stylesheet is cached separately from the HTML, so the page ships what
// it needs). These tests compare the committed contribute/index.html with the
// committed index.html and about/index.html, and run the real
// /assets/js/pages/contribute.js against the page:
//   1. The header matches the homepage's, control for control. The only
//      differences allowed are the wordmark (one home link here) and the
//      homepage-relative Standards link. The page is not in the primary
//      navigation, so nothing in the header is marked current.
//   2. The header and masthead rules match the homepage's, and the
//      reading-surface, share and focus rules match the About page's.
//   3. Title, canonical, social metadata, Markdown alternate and structured
//      data are present and agree with each other.
//   4. The eight sections are there, in order, with title-case headings, and
//      the eight areas of collaboration.
//   5. Editorial guardrails: RDP is described as an independent digital
//      publication, with no nonprofit, staffed-department or newsroom claims;
//      nothing promises compensation, employment, publication, internships or
//      partnerships; terms are agreed before work begins; final editorial
//      authority stays with RDP.
//   6. Proposals go to the press address through a mailto link with a
//      prefilled subject, inside Cloudflare's email_off fence. Confidential
//      sources are sent to Secure Tips, and the policy links resolve.
//   7. Privacy: no analytics, form, third-party resource, inline script,
//      storage or network request; the no-referrer policy is set.
//   8. The footer is the shared footer with this page marked current; the
//      sitemap, _headers, analytics audit and Markdown builder know the page.
//   9. The page script: mobile menu, share (native, clipboard, failure),
//      and no vault shortcut on the wordmark.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:contribute
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('contribute', 'index.html');
const homeHtml = read('index.html');
const aboutHtml = read('about', 'index.html');
const PAGE_URL = 'https://restoring-democracy.org/contribute/';
const PAGE_TITLE = "Contribute & Collaborate | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/contribute.js';
const pageJs = read('assets', 'js', 'pages', 'contribute.js');
const PRESS = 'press@restoring-democracy.org';
const MAILTO = `mailto:${PRESS}?subject=Contribution%20Proposal`;
const HOME_NAME = "Restoring Democracy's Promise home";

// ── Markup comparison ───────────────────────────────────────────────────────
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

// ── CSS comparison: "media|selector" -> declarations ────────────────────────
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

// ── Running the page script ─────────────────────────────────────────────────
function load({ share, clipboard } = {}) {
  const { document, Event } = parseHTML(pageHtml);
  const timers = [];
  const location = { href: PAGE_URL };
  const window = { addEventListener() {}, scrollY: 0, scrollTo() {}, location };
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) navigator.clipboard = { writeText: clipboard };
  const context = { window, document, navigator, setTimeout: fn => timers.push(fn), clearTimeout() {} };
  vm.runInNewContext(pageJs, context);
  const click = el => {
    const ev = new Event('click', { bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  return {
    document, location, click, context,
    link: document.querySelector('nav a[href="/"]'),
    status: () => document.getElementById('share-status').textContent,
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const page = parseHTML(pageHtml).document;
const home = parseHTML(homeHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const mainText = text(main) + ' ' + text(page.querySelector('header.home-masthead'));
const section = id => page.getElementById(id).closest('section');

const SECTIONS = [
  ['what-we-publish', 'What We Publish'],
  ['ways-to-contribute', 'Ways to Contribute'],
  ['who-we-welcome', 'Who We Welcome'],
  ['how-to-submit', 'How to Submit a Proposal'],
  ['standards-independence', 'Editorial Standards & Independence'],
  ['compensation-rights', 'Compensation & Publication Rights'],
  ['protecting-sources', 'Protecting Confidential Sources'],
];
const AREAS = [
  'Investigative Journalism', 'Public Records Research', 'Civic Education',
  'Data Analysis & Visualization', 'Academic & Subject-Matter Expertise',
  'Technical Development', 'Research Verification & Fact-Checking', 'Editorial Assistance',
];
// Title case as the site uses it: every word capitalized except short
// articles, conjunctions and prepositions after the first word.
const MINOR = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
function isTitleCase(heading) {
  return heading.split(/\s+/).every((word, i) => {
    if (word === '&') return true;
    return word.split('-').every(part => (i > 0 && MINOR.has(part)) || /^[A-Z]/.test(part));
  });
}

const tests = {
  'the header markup is the homepage header, control for control'() {
    const mine = page.querySelector('nav.nav-bar').cloneNode(true);
    const theirs = home.querySelector('nav.nav-bar').cloneNode(true);
    assert.equal(mine.querySelectorAll('[aria-current]').length, 0, 'the page is not in the primary navigation');
    assert.equal(mine.querySelectorAll('a[href="/contribute/"]').length, 0, 'no primary-navigation link to this page');
    for (const el of theirs.querySelectorAll('a[href="#standards"]')) el.setAttribute('href', '/#standards');
    const myMark = mine.querySelector('a.site-brand');
    const theirMark = theirs.querySelector('div.home-brand');
    const picture = el => { const p = shape(el.querySelector('picture')); p.children[1].attrs.class = '(wordmark)'; return p; };
    assert.deepEqual(picture(myMark), picture(theirMark.querySelector('a.home-brand-link')));
    myMark.remove();
    theirMark.remove();
    assert.deepEqual(shape(mine), shape(theirs));
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(home));
  },

  'the header and masthead rules match the homepage'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(homeHtml);
    const pick = rules => Object.fromEntries([...rules].filter(([key]) => /\.home-(nav|masthead)/.test(key)).sort());
    assert.ok(Object.keys(pick(theirs)).length >= 6);
    assert.deepEqual(pick(mine), pick(theirs));
    assert.equal(mine.get('|.site-wordmark'), theirs.get('|.home-wordmark'));
    assert.ok(![...mine.keys()].some(key => /\.home-(brand|wordmark)/.test(key)), 'no homepage wordmark rules on this page');
  },

  'the reading-surface, share and focus rules match the About page'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(aboutHtml);
    const borrowed = [...mine.keys()].filter(key =>
      !/\.contribute-/.test(key) && !key.startsWith('@media print|') && /\.about-|\.share-toast|\.back-to-top|:focus-visible/.test(key));
    // The print rule (chrome hidden on paper) is this page's own, as on Secure Tips.
    assert.ok(borrowed.length >= 20, `expected the shared rules, found ${borrowed.length}`);
    for (const key of borrowed) {
      assert.ok(theirs.has(key), `"${key}" is not an About rule; give page-only rules a .contribute-* selector`);
      assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from the About page`);
    }
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    for (const name of [...used].filter(c => /^(about|contribute)-/.test(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used but has no rule on the page`);
    }
  },

  'the wordmark is one home link, with no shutter button or vault shortcut'() {
    const t = load();
    assert.equal(t.document.querySelectorAll('nav a[href="/"]').length, 1);
    assert.equal(t.link.querySelector('img').getAttribute('alt'), HOME_NAME);
    assert.equal(t.document.getElementById('main-logo'), null);
    for (let i = 0; i < 7; i++) assert.equal(t.click(t.link.querySelector('img')), false, 'taps are plain link activations');
    assert.equal(t.location.href, PAGE_URL);
    assert.doesNotMatch(pageJs, /vault|main-logo/);
    assert.doesNotMatch(pageHtml, /vault\.html|id="main-logo"/);
    const wordmarks = [...page.querySelectorAll('img')].filter(img => !img.closest('footer'));
    assert.equal(wordmarks.length, 1, 'one image above the footer: the header wordmark');
    assert.equal(page.querySelector('header.home-masthead').querySelectorAll('img, picture, svg, button').length, 0);
  },

  'title, canonical, social metadata, Markdown alternate and structured data agree'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    const description = meta('meta[name="description"]');
    assert.equal(page.querySelector('title').textContent, PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    assert.equal(page.querySelector('link[rel="alternate"][type="text/markdown"]').getAttribute('href'), '/contribute/index.md');
    for (const sel of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) assert.equal(meta(sel), PAGE_TITLE, sel);
    for (const sel of ['meta[property="og:url"]', 'meta[name="twitter:url"]']) assert.equal(meta(sel), PAGE_URL, sel);
    for (const sel of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) assert.equal(meta(sel), description, sel);
    assert.ok(description.length >= 70 && description.length <= 200, 'a useful meta description');
    assert.match(description, /independent digital publication/);
    assert.equal(meta('meta[property="og:image"]'), meta('meta[name="twitter:image"]'));
    assert.ok(fs.existsSync(path.join(root, new URL(meta('meta[property="og:image"]')).pathname)), 'the social image exists');
    assert.equal(meta('meta[name="twitter:card"]'), 'summary_large_image');
    const blocks = page.querySelectorAll('script[type="application/ld+json"]');
    assert.equal(blocks.length, 1);
    const data = JSON.parse(blocks[0].textContent);
    assert.equal(data['@type'], 'WebPage');
    assert.equal(data['@id'], `${PAGE_URL}#webpage`);
    assert.equal(data.url, PAGE_URL);
    assert.equal(data.name, PAGE_TITLE);
    assert.equal(data.description, description);
    assert.deepEqual(data.publisher, { '@id': 'https://restoring-democracy.org/#organization' });
    assert.deepEqual(data.isPartOf, { '@id': 'https://restoring-democracy.org/#website' });
    assert.match(homeHtml, /"@id": "https:\/\/restoring-democracy\.org\/#website"/, 'the homepage defines the WebSite node');
    const updated = main.querySelector('time').getAttribute('datetime');
    assert.equal(data.dateModified, updated, 'the visible "Last updated" date and dateModified move together');
  },

  'the eight sections are present, in order, with title-case headings'() {
    const h1 = page.querySelectorAll('h1');
    assert.equal(h1.length, 1);
    assert.equal(text(h1[0]), 'Contribute & Collaborate');
    assert.equal(h1[0].id, 'page-title');
    assert.equal(h1[0].getAttribute('class'), home.querySelector('header.home-masthead h1').getAttribute('class'));
    assert.match(text(page.querySelector('header.home-masthead p')), /^Restoring Democracy’s Promise is an independent digital publication\./);
    const h2s = [...main.querySelectorAll('h2')];
    assert.deepEqual(h2s.map(h => [h.id, text(h)]), SECTIONS);
    for (const [id] of SECTIONS) assert.equal(section(id).getAttribute('aria-labelledby'), id);
    for (const h of [...h2s, ...main.querySelectorAll('h3, dt')]) assert.ok(isTitleCase(text(h)), `"${text(h)}" is in title case`);
    const levels = [...page.querySelectorAll('main h1, main h2, main h3, main h4, h1')].map(h => Number(h.tagName[1]));
    levels.reduce((prev, level) => { assert.ok(level <= prev + 1, `heading level jumps from ${prev} to ${level}`); return level; });
  },

  'the eight areas of collaboration, each with a description'() {
    const areas = [...section('ways-to-contribute').querySelectorAll('article.contribute-area')];
    assert.deepEqual(areas.map(a => text(a.querySelector('h3'))), AREAS);
    for (const area of areas) assert.ok(text(area.querySelector('p')).length > 40, text(area.querySelector('h3')));
  },

  'who we welcome names every audience in the brief'() {
    const welcome = text(section('who-we-welcome'));
    for (const who of ['journalists', 'educators', 'researchers', 'students', 'technical professionals', 'relevant expertise']) {
      assert.ok(welcome.includes(who), who);
    }
  },

  'guardrails: an independent digital publication, with no institutional or staffing claims'() {
    assert.match(mainText, /independent digital publication/);
    assert.doesNotMatch(mainText, /non-?profit|501\(c\)|charit|foundation|department|division|newsroom|our staff|staff (writers|reporters)|fellowship|tax-deductible|donat/i);
    // The page sends people elsewhere for help; it never names a person or role
    // as the recipient.
    assert.doesNotMatch(mainText, /editor-in-chief|managing editor|desk\b/i);
  },

  'guardrails: nothing is promised, terms come first, and RDP keeps final authority'() {
    const comp = text(section('compensation-rights'));
    assert.match(comp, /does not guarantee publication, compensation or an ongoing role/);
    assert.match(comp, /does not, by itself, create an employment relationship, an internship or an institutional partnership/);
    assert.match(comp, /Compensation, attribution, publication rights and any republication arrangements must be agreed upon in writing before collaborative work begins/);
    assert.match(text(section('standards-independence')), /Final editorial authority rests with Restoring Democracy’s Promise/);
    // No sentence offers pay, a job, an internship, publication or a partnership.
    const sentences = mainText.split(/(?<=[.!?])\s+/);
    const offers = /\b(will|we)\s+(pay|compensate|hire|employ|publish your|offer (paid|an internship|employment|a partnership))\b|\b(paid (positions?|internships?)|stipend|honorari(um|a)|we are hiring)\b/i;
    for (const s of sentences) assert.doesNotMatch(s, offers, s);
    for (const word of ['internship', 'employment', 'partnership', 'compensation']) {
      for (const s of sentences.filter(x => new RegExp(word, 'i').test(x))) {
        assert.match(s, /\b(not|no|before|must be agreed|agreed upon)\b/i, `"${word}" appears only in a qualifying sentence: ${s}`);
      }
    }
  },

  'proposals go to the press address with a prefilled subject, inside the email_off fence'() {
    const mail = [...main.querySelectorAll('a[href^="mailto:"]')];
    assert.equal(mail.length, 2, 'the proposal button and the written address');
    for (const a of mail) assert.equal(a.getAttribute('href'), MAILTO);
    assert.equal(text(mail[0]), 'Email a Proposal');
    assert.equal(text(mail[1]), PRESS);
    assert.ok(mail.every(a => section('how-to-submit').contains(a)), 'both are in How to Submit a Proposal');
    const fenced = pageHtml.match(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g) || [];
    const inMain = fenced.filter(f => f.includes('Contribution%20Proposal'));
    assert.equal(inMain.length, 2, 'both proposal links are fenced');
    assert.match(text(section('how-to-submit')), /“Contribution Proposal” in the subject line/);
    const addresses = new Set((pageHtml.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map(a => a.toLowerCase()));
    assert.deepEqual([...addresses], [PRESS], 'the press address is the only address on the page');
  },

  'confidential sources are sent to Secure Tips, not to email'() {
    const sources = section('protecting-sources');
    assert.ok(sources.querySelector('a[href="/secure-tips/"]'));
    assert.match(text(sources), /do not send them through the proposal process or by ordinary email/);
    assert.match(text(section('how-to-submit')), /Do not include confidential documents, or information that could identify a confidential source/);
    assert.match(text(section('how-to-submit')), /Standard email is not end-to-end encrypted/);
    assert.doesNotMatch(mainText, /Signal (username|number)|restoredemocracy\.01|passmail/i, 'contact details for sources stay on Secure Tips');
  },

  'every policy link resolves to an existing page and anchor'() {
    const expected = ['/journalism/', '/analytics/', '/privacy-policy/#information-we-collect', '/#standards', '/ai-use/', '/corrections/', '/secure-tips/', '/privacy-policy/#source-protection', '/ai-use/#sources-privacy'];
    const internal = [...main.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href'));
    assert.deepEqual(internal, expected);
    for (const href of internal) {
      const [pathname, hash] = href.split('#');
      const file = path.join(root, pathname, 'index.html');
      assert.ok(fs.existsSync(file), href);
      if (hash) assert.ok(parseHTML(fs.readFileSync(file, 'utf8')).document.getElementById(hash), `${href}: the anchor exists`);
    }
    for (const a of main.querySelectorAll('a')) {
      assert.ok(!a.hasAttribute('target'), 'links open in the same tab');
      assert.ok(text(a).length > 3, 'descriptive link text');
    }
  },

  'privacy: no analytics, form, third-party resource, inline script or storage'() {
    assert.equal(page.querySelector('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
    assert.doesNotMatch(pageHtml, /goatcounter|gc\.zgo\.at|googletagmanager|google-analytics|cloudflareinsights|tally\.so|typeform|google\.com\/forms/i);
    assert.equal(page.querySelectorAll('form, input, textarea, select, iframe, object, embed').length, 0);
    for (const el of page.querySelectorAll('script[src], link[href], img[src], source[srcset], iframe[src]')) {
      const url = el.getAttribute('src') || el.getAttribute('href') || el.getAttribute('srcset');
      if (el.tagName === 'LINK' && /^(canonical|alternate)$/i.test(el.getAttribute('rel') || '')) continue;
      assert.ok(!/^(https?:)?\/\//i.test(url), `third-party resource ${url}`);
    }
    const external = [...page.querySelectorAll('a[href^="http"]')].map(a => a.getAttribute('href'));
    assert.ok(external.every(href => href.startsWith('https://investigations.restoring-democracy.org')), 'only the publication’s own investigations site');
    const srcs = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT]);
    assert.equal(page.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.doesNotMatch(pageHtml, /\son[a-z]+=/i, 'no inline event handlers');
    const executable = pageJs.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(executable, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|goatcounter/i);
    assert.match(read('scripts', 'audit_analytics.py'), /"contribute\/": "contribution-proposal page; analytics deliberately excluded"/);
  },

  'the footer is the shared footer, with this page marked current'() {
    const footer = require('./build_footer.js');
    assert.ok(footer.PAGES.some(([p, f]) => p === '/contribute/' && f === 'contribute/index.html'));
    assert.equal(footer.applyFooter(pageHtml, '/contribute/'), pageHtml, 'generated by npm run build:footer');
    const current = page.querySelectorAll('footer [aria-current="page"]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute('href'), '/contribute/');
    assert.equal(text(current[0]), 'Contribute & Collaborate');
    // In the Publication column, after Editorial Team.
    const links = [...page.querySelectorAll('footer a')].map(a => a.getAttribute('href'));
    assert.equal(links[links.indexOf('/team/') + 1], '/contribute/');
  },

  'sitemap, _headers and the Markdown builder know the page'() {
    assert.match(read('sitemap.xml'), /<loc>https:\/\/restoring-democracy\.org\/contribute\/<\/loc>\s*<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    assert.match(read('_headers'), /\/contribute\/index\.md\n  Content-Type: text\/markdown; charset=utf-8\n  Link: <https:\/\/restoring-democracy\.org\/contribute\/>; rel="canonical"/);
    assert.match(read('scripts', 'build_markdown.js'), /'\/contribute\/'/);
    const md = read('contribute', 'index.md');
    assert.match(md, /^---\ntitle: "Contribute & Collaborate \| Restoring Democracy's Promise"/);
    assert.match(md, /\[Email a Proposal\]\(mailto:press@restoring-democracy\.org\?subject=Contribution%20Proposal\)/);
    assert.doesNotMatch(md, /Skip to main content|Share This Page|Site information|email_off/);
  },

  'content is visible without JavaScript, with a skip link to the main landmark'() {
    assert.equal(page.querySelectorAll('.reveal, .hero-enter, .hero-rise, [hidden]').length, 0);
    assert.equal(page.querySelector('body > a.skip-link').getAttribute('href'), '#main-content');
    assert.equal(page.querySelectorAll('main#main-content').length, 1);
  },

  'the hamburger opens and closes the mobile menu'() {
    const t = load();
    const toggle = t.document.getElementById('mobile-toggle');
    const menu = t.document.getElementById('mobile-menu');
    t.click(toggle);
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    t.click(menu.querySelector('a'));
    assert.ok(!menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  },

  async 'share uses the native share sheet, then the clipboard, and reports failure'() {
    const shared = [];
    let t = load({ share: async data => { shared.push({ ...data }); } });
    await t.context.shareThisPage();
    assert.deepEqual(shared, [{ title: PAGE_TITLE, text: "Contribute to and collaborate with Restoring Democracy's Promise", url: PAGE_URL }]);
    assert.equal(t.status(), 'Shared successfully.');
    t.pause();
    assert.equal(t.status(), '');
    const copied = [];
    t = load({ clipboard: async url => { copied.push(url); } });
    await t.context.shareThisPage();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');
    t = load();
    await t.context.shareThisPage();
    assert.equal(t.status(), 'Unable to share right now. You can copy the URL from your browser bar.');
    const abort = Object.assign(new Error('dismissed'), { name: 'AbortError' });
    t = load({ share: async () => { throw abort; }, clipboard: async url => { copied.push(url); } });
    await t.context.shareThisPage();
    assert.equal(t.status(), '', 'dismissing the share sheet says nothing');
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
