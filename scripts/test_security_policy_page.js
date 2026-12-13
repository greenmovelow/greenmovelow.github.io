// Regression tests for the Security & Vulnerability Disclosure page: its
// header, reading surface, structure, the approved and preserved wording,
// its exclusion from readership analytics, and its scripts.
//
// /security-policy/ carries the AI Use page's header and reading-surface
// rules (themselves the Privacy Policy's) in its own inline <style>, and the
// standard administrative footer with this page's own destinations. These
// tests compare the committed security-policy/index.html with the committed
// ai-use/index.html and with the previous page on main, and run the real
// /assets/js/pages/security-policy-v2.js:
//   1. The header markup is the AI Use header, control for control.
//   2. Every rule shared with AI Use is identical.
//   3. Title, canonical, metadata and structured data are consistent.
//   4. The masthead shows the effective and updated dates; no version.
//   5. Seven sections in the approved order, title-case headings, a matching
//      contents list, no duplicate ids.
//   6. Security at a Glance and the news-tip notice read as approved, and the
//      reporting address appears before the contents list.
//   7. Both Safe Harbor paragraphs are word for word the previous page's.
//   8. Contacts, scope, providers, research rules, expectations and the
//      non-qualifying list are all still there.
//   9. No GoatCounter or other tracker; the analytics audit excludes the
//      page; no-referrer; email addresses fenced from Cloudflare obfuscation.
//  10. Everything readable without JavaScript.
//  11. The whole wordmark is one home link; no vault shortcut.
//  12. Scripts, the mobile menu, canonical-only sharing and mixed caches.
//  13. The Markdown companion carries the whole policy and no interface text.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:security
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('security-policy', 'index.html');
const aiUseHtml = read('ai-use', 'index.html');
const homeHtml = read('index.html');
const markdown = read('security-policy', 'index.md');
const PAGE_URL = 'https://restoring-democracy.org/security-policy/';
const PAGE_TITLE = "Security & Vulnerability Disclosure Policy | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/security-policy-v3.js';
const pageJs = read('assets', 'js', 'pages', 'security-policy-v3.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/security-policy-v2.js';
const PREV_SHA256 = '113b27b549fda8c4cc48fdc657e263c6cfe690badea4d2d5f48efa12629b7345';
const prevJs = read('assets', 'js', 'pages', 'security-policy-v2.js');
// The previous page's script, frozen: cached copies of the previous page
// still load it from this path. Change it only by adding a new versioned file.
const LEGACY_SCRIPT = '/assets/js/pages/security-policy.js';
const LEGACY_SHA256 = '89d5883a944be9f8f5288ace3490712c780618654216e90f85e311a3ad909c21';
const legacyJs = read('assets', 'js', 'pages', 'security-policy.js');
const actionsJs = read('assets', 'js', 'actions.js');

const DESCRIPTION = 'How to report security vulnerabilities to Restoring Democracy’s Promise, including research guidelines, scope, safe harbor, and coordinated disclosure.';
const EMAIL = 'security@restoring-democracy.org';
const SECTIONS = [
  ['how-to-report', 'How to Report a Vulnerability'],
  ['scope', 'Scope'],
  ['safe-harbor', 'Safe Harbor'],
  ['guidelines', 'Guidelines for Researchers'],
  ['source-protection', 'Protecting Sources and Confidential Information'],
  ['what-to-expect', 'What to Expect From Us'],
  ['non-qualifying', 'Reports That Usually Do Not Qualify'],
];
// Pinned word for word: the previous page's two Safe Harbor paragraphs.
const SAFE_HARBOR = [
  'We will not pursue or support legal action against researchers who, in good faith, discover and report vulnerabilities in accordance with this policy. We consider security research conducted consistent with these guidelines to be authorized, and we will work with you to understand and resolve the issue promptly.',
  'If a third party initiates legal action against you for activity carried out in good-faith compliance with this policy, we will make it known that your conduct was authorized. If you are ever unsure whether a specific action is permitted, ask us first.',
];
const GLANCE = [
  `Report vulnerabilities to ${EMAIL}.`,
  'Research must remain within the scope of this policy.',
  'We typically acknowledge credible reports within a few business days.',
  'Stop immediately if you encounter confidential or personal information.',
  'We do not operate a paid bug-bounty program.',
];
const REPORT_ITEMS = [
  'The affected URL, page, or component.',
  'A clear description of the issue and its potential impact.',
  'Step-by-step instructions to reproduce it.',
  'A proof of concept, screenshots, or relevant request and response details.',
  'How you would like to be credited, or whether you prefer to remain anonymous.',
];
const IN_SCOPE = [
  'The public website at restoring-democracy.org, including its exhibits and infographics.',
  'Our published static assets and configuration served from that domain.',
];
const OUT_OF_SCOPE = [
  'investigations.restoring-democracy.org: our newsletter and articles are hosted by Substack. Report issues there to Substack.',
  'Third-party platforms we rely on, including Cloudflare, Netlify, Substack, Zoho Mail, Tally, and GitHub. Report vulnerabilities in those services to the respective provider.',
];
const EXPECT = [
  'We will acknowledge credible reports as promptly as we can, typically within a few business days.',
  'We will keep you reasonably informed as we validate the issue and work toward a fix.',
  'With your permission, we are glad to credit your contribution publicly. If you prefer to remain anonymous, we will respect that.',
  'We do not operate a paid bug-bounty program, but we value and acknowledge responsible disclosure.',
];
const NON_QUALIFYING = [
  'Findings from automated scanners without a working proof of concept.',
  'Missing or misconfigured security headers, or other best-practice recommendations, without a concrete exploit.',
  'Rate-limiting or brute-force observations without demonstrated impact.',
  'Clickjacking on pages without sensitive actions, self-XSS, or issues requiring unlikely user interaction or end-of-life browsers.',
  'Social engineering, physical attacks, and denial-of-service.',
  'Vulnerabilities in third-party platforms (see Scope).',
];
const SOURCE_PROTECTION = [
  'If you encounter confidential source material, unpublished reporting, or personal information during your research, stop immediately. Do not access, copy, modify, or retain the material. Notify us promptly without including sensitive information in your initial report.',
  'Respecting these safeguards is an essential condition of good-faith research under this policy.',
];

// The Security Policy page as it was before: the square logo and "RDP" text
// inside the home link, a hero share button, and a menu that is not inert.
// It loads the legacy script.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><head><link rel="canonical" href="${PAGE_URL}"><title>${PAGE_TITLE}</title></head><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="Restoring Democracy's Promise home"><span>RDP</span></a>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/about/">About</a></div></nav>
  <button id="share-policy" type="button">Share this page</button><p id="share-status"></p>
  <button id="back-to-top"></button></body></html>`;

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
const aiUse = parseHTML(aiUseHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const all = () => text(main);
const sectionOf = id => page.getElementById(id).closest('section');
const sectionText = id => text(sectionOf(id));
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to']);
const git = (...args) => require('node:child_process').execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
let previousHtml = null;
// The page as it stood on main before this redesign. A shallow CI checkout
// may lack that commit; the pinned constants above still apply there.
try { previousHtml = git('show', 'bdf6073bd2f2f7fb0218deb6511ab3ffe226f913:security-policy/index.html'); } catch { /* see below */ }

const tests = {
  'the previous script generation is frozen and never loaded by this page'() {
    assert.equal(page.querySelectorAll(`script[src="${PREV_SCRIPT}"]`).length, 0);
    assert.ok(!pageHtml.includes(`${PREV_SCRIPT}"`), 'no reference to the previous script anywhere in the page');
    assert.equal(crypto.createHash('sha256').update(prevJs).digest('hex'), PREV_SHA256,
      `${PREV_SCRIPT} is frozen for cached copies of the previous page; put new behaviour in a new versioned file`);
    assert.notEqual(prevJs, pageJs);
  },
  'the header markup is the AI Use header, control for control'() {
    const mine = page.querySelector('nav.nav-bar');
    assert.equal(mine.querySelectorAll('[aria-current]').length, 0, 'the Security Policy is not a header item');
    assert.deepEqual(shape(mine), shape(aiUse.querySelector('nav.nav-bar')));
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(aiUse), 'the spacer under the fixed header');
    const skip = doc => shape(doc.querySelector('a.skip-link'));
    assert.deepEqual(skip(page), skip(aiUse), 'the same skip link');
    assert.ok(page.getElementById('main-content'), 'the skip link has a target');
    assert.equal(mine.querySelectorAll('img#main-logo, .home-brand-shutter').length, 0, 'no separate shutter and lettering');
  },

  'the footer is the standard footer with this page\'s destinations and both addresses'() {
    const footer = page.querySelector('footer');
    assert.equal(footer.getAttribute('class'), aiUse.querySelector('footer').getAttribute('class'));
    assert.deepEqual([...footer.querySelectorAll('a')].map(a => a.getAttribute('href')), [
      '/journalism/', '/dream_machine/', '/iowa-doge-pension-privatize/', '/the-god-machine/', '/pincer-dataviz/', '/pincer-financial/',
      '/about/', '/team/', '/#standards', '/ai-use/', '/privacy-policy/', '/security-policy/', '/secure-tips/',
      'mailto:webmaster@restoring-democracy.org', `mailto:${EMAIL}`,
    ]);
    const current = footer.querySelectorAll('[aria-current]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute('href'), '/security-policy/');
    for (const line of ['Quantifying the Truth', 'Engineering Precision Journalism', 'Security Reports', '© 2023–2026 Restoring Democracy\'s Promise. All rights reserved.']) {
      assert.ok(text(footer).includes(line), line);
    }
  },

  'every rule shared with AI Use is identical, and every page class has a rule'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(aiUseHtml);
    const shared = [...mine.keys()].filter(key => theirs.has(key));
    assert.ok(shared.length >= 60, `expected the AI Use page's rules, found ${shared.length}`);
    for (const key of shared) assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from AI Use`);
    // Only AI Use's own classes are left behind.
    for (const key of [...theirs.keys()].filter(key => !mine.has(key))) {
      assert.match(key, /policy-glance|policy-beat|policy-uses|policy-closing/, `${key} is missing`);
    }
    assert.ok(![...mine.keys()].some(key => !key.startsWith('@media print|') && /\.nav-bar|\.h-16/.test(key)), 'the header is not restyled');
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    for (const name of [...used].filter(c => /^(policy|footer|site|share)-/.test(c) && !['footer-tooltip', 'site-brand'].includes(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
    assert.doesNotMatch(pageHtml, /text-transform:\s*capitalize/, 'capitalization is in the HTML, not CSS');
    const own = pageHtml.slice(pageHtml.indexOf('<header class="'), pageHtml.indexOf('</main>'));
    assert.doesNotMatch(own, /gradient|brand-gold|brand-orange|#d4af37|mono-label|hero-|reveal|badge|card/i, 'no gradients, gold, orange, eyebrows, animations or cards in the masthead or body');
    assert.equal(page.querySelectorAll('main .bg-brand-green, main .bg-brand-green-dark').length, 0, 'no dark green body sections');
  },

  'title, canonical, metadata and structured data are consistent'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.equal(text(page.querySelector('title')), PAGE_TITLE);
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    assert.equal(meta('meta[property="og:image"]'), 'https://restoring-democracy.org/assets/og/Banner_RDP_Gen3_Gold_Aperture_1536.png');
    assert.equal(meta('meta[name="twitter:image"]'), 'https://restoring-democracy.org/assets/og/Banner_RDP_Gen3_Gold_Aperture_1536.png');
    const alt = page.querySelector('link[rel="alternate"][type="text/markdown"]');
    assert.equal(alt.getAttribute('href'), '/security-policy/index.md');
    assert.equal(alt.getAttribute('title'), 'Markdown version');
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      assert.equal(meta(sel), DESCRIPTION, sel);
    }
    const graph = [...page.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).flatMap(d => d['@graph'] || [d]);
    const webpage = graph.find(d => d['@type'] === 'WebPage');
    assert.equal(webpage.name, 'Security & Vulnerability Disclosure');
    assert.equal(webpage.headline, 'Security & Vulnerability Disclosure');
    assert.equal(webpage.description, DESCRIPTION);
    assert.equal(webpage.url, PAGE_URL);
    assert.equal(webpage.datePublished, '2026-06-14');
    assert.equal(webpage.dateModified, '2026-12-13');
    assert.equal(webpage.version, undefined, 'no invented version number');
    assert.deepEqual(webpage.publisher, { '@id': 'https://restoring-democracy.org/#organization' });
    assert.equal(webpage.isPartOf.url, 'https://restoring-democracy.org/');
    const org = graph.find(d => d['@type'] === 'NewsMediaOrganization');
    const homeOrg = [...parseHTML(homeHtml).document.querySelectorAll('script[type="application/ld+json"]')]
      .map(s => JSON.parse(s.textContent)).flatMap(d => d['@graph'] || [d]).find(d => d['@id'] === org['@id']);
    assert.ok(homeOrg, 'the publisher is the homepage organization entity');
    for (const key of ['@type', 'name', 'url']) assert.equal(org[key], homeOrg[key], key);
    assert.deepEqual(org.logo, homeOrg.logo, 'the logo matches the homepage organization');
    assert.deepEqual(org.logo, { '@type': 'ImageObject', url: 'https://restoring-democracy.org/assets/Square_logo_green.png', width: 1024, height: 1024 });
  },

  'the masthead is text only, with the effective and updated dates'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button, a').length, 0, 'no duplicate wordmark or share button');
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(text(h1), 'Security & Vulnerability Disclosure');
    assert.equal(h1.getAttribute('class'), aiUse.querySelector('header.home-masthead h1').getAttribute('class'));
    const paras = [...masthead.querySelectorAll('p')];
    assert.equal(paras.length, 2, 'no eyebrow label or tagline');
    assert.equal(text(paras[0]), 'How to report security vulnerabilities affecting Restoring Democracy’s Promise and coordinate their disclosure.');
    assert.equal(text(paras[1]), 'Effective Date: June 14, 2026 · Last Updated: December 13, 2026');
    assert.deepEqual([...paras[1].querySelectorAll('time')].map(t => t.getAttribute('datetime')), ['2026-06-14', '2026-12-13']);
    assert.doesNotMatch(pageHtml, /Responsible Disclosure<\/p>|Coordinated disclosure for security researchers acting in good faith|rule-gold|Version \d/);
  },

  'seven sections in the approved order, with a matching contents list and no duplicate ids'() {
    const h2s = [...main.querySelectorAll('section.policy-section > h2')];
    assert.deepEqual(h2s.map(h => [h.id, text(h)]), SECTIONS);
    for (const h of h2s) assert.ok(h.closest('section').getAttribute('aria-labelledby') === h.id);
    const ids = [...page.querySelectorAll('[id]')].map(el => el.id);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'duplicate ids');
    const toc = main.querySelector('nav.policy-toc');
    assert.equal(text(toc.querySelector('h2')), 'Table of Contents');
    assert.deepEqual([...toc.querySelectorAll('ol > li > a')].map(a => [a.getAttribute('href'), text(a)]), SECTIONS.map(([id, t]) => [`#${id}`, t]));
    for (const a of page.querySelectorAll('a[href^="#"]')) {
      assert.ok(page.getElementById(a.getAttribute('href').slice(1)), `${a.getAttribute('href')} resolves`);
    }
    assert.match(pageHtml, /\.policy-body \[id\] \{ scroll-margin-top: 1\.25rem; \}/, 'anchored headings clear the fixed header');
    // The previous page had no section ids, so there are no old deep links to keep.
    const before = previousHtml && parseHTML(previousHtml).document;
    if (before) {
      for (const el of before.querySelectorAll('main [id]')) assert.ok(page.getElementById(el.id), `#${el.id} is kept`);
    }
  },

  'headings are in title case and nest without skipping a level'() {
    const headings = [...page.querySelectorAll('header.home-masthead h1, main h2, main h3, main h4, main h5, main h6')];
    let last = 0;
    for (const h of headings) {
      const level = Number(h.tagName[1]);
      assert.ok(level <= last + 1, `${text(h)} skips a level`);
      last = level;
      text(h).split(/\s+/).forEach((word, i) => {
        const bare = word.replace(/^[("]+|[)",.:?]+$/g, '');
        if (!/^[a-z]/.test(bare) || bare === 'security.txt') return;
        assert.ok(i > 0 && SMALL_WORDS.has(bare), `"${text(h)}": "${word}" should be capitalized`);
      });
    }
  },

  'Security at a Glance comes first, with the reporting address and the news-tip notice'() {
    const callout = main.querySelector('section.policy-callout');
    assert.ok(callout === main.querySelector('.policy-col').firstElementChild, 'the summary comes first');
    assert.equal(text(callout.querySelector('h2')), 'Security at a Glance');
    assert.equal(text(callout.querySelector('p')), 'Restoring Democracy’s Promise welcomes good-faith security research that helps protect our readers, sources, and systems.');
    assert.deepEqual([...callout.querySelectorAll('li')].map(text), GLANCE);
    assert.ok(callout.querySelector(`a[href="mailto:${EMAIL}"]`), 'the reporting address is a link in the summary');
    const notice = callout.nextElementSibling;
    assert.ok(notice.matches('aside.policy-notice'));
    assert.equal(notice.getAttribute('aria-labelledby'), 'news-tips');
    assert.equal(text(notice), 'Reporting a confidential news tip? For documents, firsthand information, or confidential material related to an investigation, use our Secure Tips page.');
    assert.equal(notice.querySelector('a').getAttribute('href'), '/secure-tips/');
    assert.ok(notice.nextElementSibling === main.querySelector('nav.policy-toc'));
    assert.doesNotMatch(pageHtml, /Our Commitment<\/span>|This channel is for security vulnerabilities only/);
  },

  'both Safe Harbor paragraphs are word for word the previous page\'s'() {
    const paras = [...sectionOf('safe-harbor').querySelectorAll('p')].map(text);
    assert.deepEqual(paras, SAFE_HARBOR);
    if (previousHtml) {
      const old = parseHTML(previousHtml).document;
      const oldSection = [...old.querySelectorAll('section')].find(s => /Safe Harbor/.test(text(s.querySelector('h2') || s)));
      assert.deepEqual([...oldSection.querySelectorAll('p')].map(text), paras, 'normalized text matches main');
    }
  },

  'contacts, scope, providers and research rules are all still there'() {
    const report = sectionOf('how-to-report');
    assert.deepEqual([...report.querySelectorAll('a')].map(a => a.getAttribute('href')), [`mailto:${EMAIL}`, '/.well-known/security.txt']);
    assert.deepEqual([...report.querySelectorAll('li')].map(text), REPORT_ITEMS);
    assert.match(text(report), /include where you can:/, 'reporting details stay requested, not required');
    assert.match(text(report), /Report promptly after discovery, and give us a reasonable opportunity to respond before any public disclosure\./);
    assert.match(text(report), /If your report contains sensitive details and you require encryption, say so in your first message and we will arrange a secure channel\./);
    const scope = [...sectionOf('scope').querySelectorAll('.policy-scope')];
    assert.deepEqual(scope.map(g => text(g.querySelector('h3'))), ['In Scope', 'Out of Scope']);
    assert.deepEqual([...scope[0].querySelectorAll('li')].map(text), IN_SCOPE);
    assert.deepEqual([...scope[1].querySelectorAll('li')].map(text), OUT_OF_SCOPE);
    assert.match(sectionText('scope'), /This policy covers the systems we operate directly\. Services we rely on but do not control are handled by their own providers\./);
    for (const provider of ['Cloudflare', 'Netlify', 'Substack', 'Zoho Mail', 'Tally', 'GitHub']) assert.ok(sectionText('scope').includes(provider), provider);
    const g = sectionText('guidelines');
    for (const phrase of ['Avoid privacy violations, data loss, and service disruption.', 'Access only data that belongs to you or to test accounts you control.',
      'Never access, modify, or destroy anyone else’s data.', 'denial-of-service tests, high-volume automated scanning, brute-force attacks, or spam',
      'social engineering of our staff or readers, or any physical access to our infrastructure', 'Give us a reasonable opportunity to remediate before disclosing publicly, and coordinate timing with us.',
      'Comply with all applicable laws throughout your research.']) assert.ok(g.includes(phrase), phrase);
    assert.deepEqual([...sectionOf('guidelines').querySelectorAll('h3')].map(text), ['Do No Harm', 'No Disruptive Testing', 'Coordinate Disclosure']);
    assert.deepEqual([...sectionOf('source-protection').querySelectorAll('p')].map(text), SOURCE_PROTECTION);
    assert.deepEqual([...sectionOf('what-to-expect').querySelectorAll('li')].map(text), EXPECT);
    assert.doesNotMatch(sectionText('what-to-expect'), /independent newsroom|large security team/);
    assert.deepEqual([...sectionOf('non-qualifying').querySelectorAll('li')].map(text), NON_QUALIFYING);
    assert.match(sectionText('non-qualifying'), /generally not treated as actionable on their own, absent a demonstrated, exploitable impact:/);
    assert.match(sectionText('non-qualifying'), /If you are unsure whether something qualifies, report it anyway and let us assess it\./);
    assert.match(text(main.querySelector('aside.policy-related')), /We may revise this policy; the current version governs\./);
    // The order the brief asks for: source protection right after the guidelines.
    assert.ok(sectionOf('guidelines').nextElementSibling === sectionOf('source-protection'));
  },

  'no GoatCounter or other tracker, excluded from the analytics audit, no referrer'() {
    assert.doesNotMatch(pageHtml, /goatcounter|gc\.zgo\.at|googletagmanager|google-analytics|gtag\(|cloudflareinsights|plausible|umami|clarity\.ms|usefathom/i);
    assert.doesNotMatch(pageJs, /goatcounter|fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|readText/);
    const audit = read('scripts', 'audit_analytics.py');
    assert.match(audit, /"security-policy\/": "security-reporting page; analytics deliberately excluded"/);
    assert.match(audit, /"secure-tips\/": "source-contact and source-intake pages"/, 'the Secure Tips exclusion is untouched');
    const out = require('node:child_process').spawnSync('python3', ['scripts/audit_analytics.py'], { cwd: root, encoding: 'utf8' }).stdout;
    const excluded = out.slice(out.indexOf('Excluded pages checked'), out.indexOf('Pages containing GoatCounter'));
    assert.match(excluded, /security-policy\/index\.html — security-reporting page; analytics deliberately excluded/);
    const violations = out.slice(out.indexOf('Violations')).split('\n').filter(l => /^\s+\S/.test(l) && !l.includes('node_modules/'));
    assert.deepEqual(violations, [], 'no published-page analytics violations');
    const referrer = page.querySelectorAll('meta[name="referrer"]');
    assert.equal(referrer.length, 1);
    assert.equal(referrer[0].getAttribute('content'), 'no-referrer');
    assert.ok(page.querySelector('head').firstElementChild === referrer[0], 'set before any request starts');
  },

  'email addresses work without JavaScript and are fenced from Cloudflare obfuscation'() {
    const mailLinks = pageHtml.match(/<a [^>]*href="mailto:[^"]+"[^>]*>[^<]*<\/a>/g);
    assert.equal(mailLinks.length, 4);
    for (const a of mailLinks) {
      const addr = a.match(/mailto:([^"]+)/)[1];
      assert.ok(a.endsWith(`>${addr}</a>`), `${addr} is shown as the link text`);
      assert.ok(pageHtml.includes(`<!--email_off-->${a}<!--/email_off-->`), `${addr} is inside email_off`);
    }
    assert.doesNotMatch(pageHtml, /email-protection|__cf_email__|data-cfemail/);
  },

  'everything is readable without JavaScript'() {
    // No content is hidden or built by script: every section, list item and
    // link above is in the static markup this test parses with no script run.
    assert.equal(main.querySelectorAll('[hidden], [aria-hidden="true"]:not(svg), details, template, noscript').length, 0);
    assert.doesNotMatch(pageHtml, /class="[^"]*\breveal\b/, 'no reveal-on-scroll content that starts invisible');
    for (const href of ['/.well-known/security.txt', '/secure-tips/', `mailto:${EMAIL}`]) assert.ok(main.querySelector(`a[href="${href}"]`), href);
    assert.ok(fs.existsSync(path.join(root, '.well-known', 'security.txt')), 'security.txt is there');
    assert.match(read('.well-known', 'security.txt'), /^Policy: https:\/\/restoring-democracy\.org\/security-policy\/$/m);
  },

  'the whole wordmark is one home link, and the vault shortcut is not on this page'() {
    const links = page.querySelectorAll('nav.nav-bar a.site-brand');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute('href'), '/');
    const t = load();
    const img = t.link.querySelector('img');
    for (let i = 0; i < 6; i++) assert.equal(t.click(img), false, 'quick repeated taps stay plain link activations');
    assert.equal(t.click(t.link, { metaKey: true }), false);
    assert.equal(t.location.href, PAGE_URL);
    assert.doesNotMatch(pageJs, /vault|main-logo/);
    assert.doesNotMatch(pageHtml, /vault\.html|id="main-logo"/);
  },

  'scripts: actions.js and the versioned page script, nothing else'() {
    const srcs = [...page.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT]);
    assert.equal(page.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.doesNotMatch(pageHtml, /\son[a-z]+\s*=/i, 'no inline event handlers');
    assert.match(actionsJs, /shareThisPage:\s*function/);
    for (const el of page.querySelectorAll('link[href], img[src], source[srcset], script[src]')) {
      const url = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('srcset');
      if (/canonical|alternate/.test(el.getAttribute('rel') || '')) continue;
      assert.ok(url.startsWith('/'), `${url} is same-origin`);
      assert.ok(fs.existsSync(path.join(root, url.split(/[ ?#]/)[0])), `${url} exists`);
    }
    assert.equal(page.querySelectorAll('form, iframe').length, 0);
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
    let t = load({ href: `${PAGE_URL}?ref=x#scope`, share: async data => { shared.push(data); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(JSON.parse(JSON.stringify(shared)), [{ title: PAGE_TITLE, url: PAGE_URL }]);
    assert.equal(t.status(), 'Shared successfully.');

    const copied = [];
    t = load({ href: `${PAGE_URL}#safe-harbor`, clipboard: async url => { copied.push(url); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');

    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    t = load({ share: async () => { throw abort; }, clipboard: async () => { throw new Error('should not copy after a cancel'); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), '', 'a cancelled share says nothing');

    t = load({ href: `${PAGE_URL}?utm=1#guidelines` });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), `Sharing is not available here. Copy this link: ${PAGE_URL}`);
    assert.equal(t.selected.length, 1);
    assert.equal(t.prompts.length, 0);
  },

  'mixed caches: versioned script for this page, the previous script frozen'() {
    assert.equal(page.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.doesNotMatch(pageHtml, /security-policy(-v2)?\.js\?/, 'no query-string cache busting');
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256);
  },

  'a cached copy of the previous page still works with the script it loads'() {
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs.replace(/new IntersectionObserver/, '({observe(){},unobserve(){}}) || new IntersectionObserver') });
    t.click(t.toggle);
    assert.equal(t.toggle.getAttribute('aria-expanded'), 'true');
    t.click(t.menu.querySelector('a'));
    assert.equal(t.menu.classList.contains('open'), false);
  },

  'the Markdown companion carries the whole policy and no interface text'() {
    assert.ok(markdown.startsWith(`---\ntitle: "${PAGE_TITLE}"\ndescription: "${DESCRIPTION}"\ncanonical: "${PAGE_URL}"\n---`));
    assert.ok(markdown.includes('# Security & Vulnerability Disclosure'));
    assert.match(markdown, /Effective Date: June 14, 2026\s+·\s+Last Updated: December 13, 2026/);
    assert.ok(markdown.includes('## Security at a Glance'));
    assert.ok(markdown.includes('**Reporting a confidential news tip?**'));
    for (const [, title] of SECTIONS) assert.ok(markdown.includes(`## ${title}`), title);
    for (const item of [...SAFE_HARBOR, ...SOURCE_PROTECTION, ...REPORT_ITEMS, ...EXPECT]) assert.ok(markdown.includes(item), item);
    for (const item of [...IN_SCOPE, ...OUT_OF_SCOPE, ...NON_QUALIFYING]) {
      assert.ok(markdown.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').includes(item), item);
    }
    assert.ok(markdown.includes(`[${EMAIL}](mailto:${EMAIL})`));
    assert.ok(markdown.includes('](https://restoring-democracy.org/.well-known/security.txt)'));
    assert.ok(markdown.includes('](https://restoring-democracy.org/secure-tips/)'));
    assert.ok(markdown.includes('We may revise this policy; the current version governs.'));
    assert.doesNotMatch(markdown, /Skip to main content|Share this page|Back to top|Browse Investigations|Subscribe|Table of Contents|webmaster@|Quantifying the Truth/i);
    const build = read('scripts', 'build_markdown.js');
    assert.match(build, /'\/security-policy\/'\]/, 'the builder lists this page');
    assert.match(read('_headers'), /\/security-policy\/index\.md\n  Content-Type: text\/markdown; charset=utf-8\n  Link: <https:\/\/restoring-democracy\.org\/security-policy\/>; rel="canonical"/);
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
