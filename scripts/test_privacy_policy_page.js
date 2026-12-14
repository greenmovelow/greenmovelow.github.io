// Regression tests for the Privacy Policy page: its header, reading surface,
// policy structure, the approved wording, and its scripts.
//
// /privacy-policy/ carries the homepage's header and the Team page's footer:
// the same markup, and the same rules in its own inline <style> (the
// stylesheet is cached separately from the HTML, so the page ships what it
// needs). These tests compare the committed privacy-policy/index.html with
// the committed index.html and team/index.html, and run the real
// /assets/js/pages/privacy-policy-v3.js against the page:
//   1. The header markup matches the homepage's, control for control. The
//      only differences allowed are the wordmark (one home link), the
//      homepage-relative Standards link (/#standards) and a closed mobile
//      menu that is inert. The footer is Team's, with this page current.
//   2. The header and masthead rules match the homepage's, and the footer,
//      share and focus rules match the Team page's.
//   3. The title, canonical, social metadata and structured data are intact;
//      the descriptions use the publication's institutional wording.
//   4. Both dates are shown under the masthead introduction.
//   5. All 16 numbered sections keep their ids, in order, under title-case
//      headings, and the table of contents links to each of them.
//   6. The approved source-protection, analytics and secure-communication
//      wording is present, and the disclosures it must keep are still there.
//   7. The whole wordmark is one link to the homepage. The five-activation
//      shortcut belongs to the homepage alone.
//   8. Scripts: actions.js, the versioned page script and GoatCounter, which
//      this ordinary public page keeps; no other third-party request.
//   9. The mobile menu: the hamburger opens and closes it, Escape closes it
//      and returns focus to the toggle, and while closed it is inert.
//  10. Sharing passes on the canonical address only.
//  11. Mixed caches: the page loads its script from a versioned path
//      (privacy-policy-v3.js) and the previous script stays, frozen, at its
//      old path (privacy-policy.js).
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:privacy
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('privacy-policy', 'index.html');
const homeHtml = read('index.html');
const teamHtml = read('team', 'index.html');
const PAGE_URL = 'https://restoring-democracy.org/privacy-policy/';
const PAGE_TITLE = "Privacy Policy | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/privacy-policy-v3.js';
const pageJs = read('assets', 'js', 'pages', 'privacy-policy-v3.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/privacy-policy-v2.js';
const PREV_SHA256 = 'ecdecdf0d738d8c9b99b7061b4a7609bbde353af7237f8ecc9eb4612d9089392';
const prevJs = read('assets', 'js', 'pages', 'privacy-policy-v2.js');
// The previous page's script, frozen: cached copies of the previous page
// still load it from this path. Change it only by adding a new versioned file.
const LEGACY_SCRIPT = '/assets/js/pages/privacy-policy.js';
const LEGACY_SHA256 = '9147b2b84e23cc765c8ede893208a04a4d49d8bb7c42020db24b522826fa3c2c';
const legacyJs = read('assets', 'js', 'pages', 'privacy-policy.js');
const actionsJs = read('assets', 'js', 'actions.js');

const SIGNAL_USERNAME = 'restoredemocracy.01';
const TIP_EMAIL = 'restoringdemocracyspromise.scoop255@passmail.net';
const COMPLIANCE = 'compliance@restoring-democracy.org';
const DESCRIPTION = "Privacy policy for Restoring Democracy's Promise (RDP), an independent digital publication specializing in investigative journalism. We collect minimal data, never sell your information, and protect source confidentiality.";
const SECTIONS = [
  ['about', 'About This Policy'],
  ['who-we-are', 'Who We Are'],
  ['information-we-collect', 'Information We Collect'],
  ['how-we-use', 'How We Use Your Information'],
  ['what-we-never-do', 'What We Will Never Do'],
  ['third-party', 'Third-Party Services'],
  ['cookies', 'Cookies & Tracking Technologies'],
  ['data-retention', 'Data Retention'],
  ['geographic-scope', 'Geographic Scope and International Processing'],
  ['source-protection', 'Source & Whistleblower Protection'],
  ['your-rights', 'Your Rights'],
  ['children', "Children's Privacy"],
  ['security', 'Data Security'],
  ['state-laws', 'State-Specific Privacy Rights'],
  ['changes', 'Changes to This Policy'],
  ['contact', 'Contact Us'],
];

// The Privacy Policy page as it was before: the square logo and "RDP" text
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
const home = parseHTML(homeHtml).document;
const team = parseHTML(teamHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = page.querySelector('main');
const sectionText = id => text(page.getElementById(id).closest('section'));
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to']);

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
    assert.equal(pageNav.querySelectorAll('[aria-current]').length, 0, 'the Privacy Policy is not a header item');
    const standards = homeNav.querySelectorAll('a[href="#standards"]');
    assert.equal(standards.length, 2, 'the homepage links to its own Standards section twice');
    for (const el of standards) el.setAttribute('href', '/#standards');
    const menu = pageNav.querySelector('#mobile-menu');
    assert.ok(menu.hasAttribute('inert'));
    assert.equal(menu.getAttribute('aria-hidden'), 'true');
    menu.removeAttribute('inert');
    menu.removeAttribute('aria-hidden');
    const mine = pageNav.querySelector('a.site-brand');
    const theirs = homeNav.querySelector('div.home-brand');
    const classes = el => el.getAttribute('class').split(/\s+/).filter(c => !/^(site|home)-brand$/.test(c)).sort();
    assert.deepEqual(classes(mine), classes(theirs), 'the same layout classes on the mark');
    assert.ok(mine.previousElementSibling === null && theirs.previousElementSibling === null, 'the mark comes first');
    const source = el => shape(el.querySelector('picture source'));
    assert.deepEqual(source(mine), source(theirs), 'the same responsive wordmark files');
    mine.remove();
    theirs.remove();
    assert.deepEqual(shape(pageNav), shape(homeNav));
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(home), 'the spacer under the fixed header');
  },

  'the footer is the shared publication footer, with this page marked current'() {
    // Content, order and contact details are checked by scripts/test_footer.js.
    assert.equal(require('./build_footer.js').applyFooter(pageHtml, '/privacy-policy/'), pageHtml, 'generated by npm run build:footer');
    const current = page.querySelectorAll('footer [aria-current="page"]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute('href'), '/privacy-policy/');
  },

  'the header and masthead rules match the homepage; footer, share and focus rules match Team'() {
    const mine = inlineRules(pageHtml);
    const fromHome = inlineRules(homeHtml);
    const fromTeam = inlineRules(teamHtml);
    const pick = (rules, re) => Object.fromEntries([...rules].filter(([key]) => re.test(key) && !/\.policy-/.test(key)).sort());
    const header = /\.home-(nav|masthead)/;
    assert.ok(Object.keys(pick(fromHome, header)).length >= 6);
    assert.deepEqual(pick(mine, header), pick(fromHome, header));
    assert.deepEqual([...mine].filter(([key]) => /wordmark|-brand/.test(key) && !/site-footer/.test(key)), [
      ['|.site-wordmark', 'display: block; height: 2.5rem; width: auto; max-width: none;'],
      ['@media (min-width: 1180px)|.site-wordmark', 'height: 2.75rem;'],
    ]);
    const shared = /\.footer-|\.home-footer|\.share-toast(:empty)?$|\.back-to-top|:focus-visible/;
    const borrowed = [...mine.keys()].filter(key => shared.test(key) && !key.startsWith('@media print|'));
    assert.ok(borrowed.length >= 10, `expected the shared rules, found ${borrowed.length}`);
    for (const key of borrowed) {
      assert.equal(mine.get(key), fromTeam.get(key), `"${key}" has drifted from the Team page`);
    }
    // Apart from hiding it in print, the page does not restyle the header.
    assert.ok(![...mine.keys()].some(key => !key.startsWith('@media print|') && /\.nav-bar|\.h-16/.test(key)));
    // Every page-only class used in the markup has a rule here.
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    for (const name of [...used].filter(c => /^(policy|footer|site|share)-/.test(c) && !['footer-tooltip', 'site-brand'].includes(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
    assert.doesNotMatch(pageHtml, /text-transform:\s*capitalize/, 'capitalization is in the HTML, not CSS');
  },

  'the title, canonical, social metadata and structured data are intact'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.ok(pageHtml.includes(`<title>${PAGE_TITLE}</title>`));
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      assert.equal(meta(sel), DESCRIPTION, sel);
    }
    assert.doesNotMatch(pageHtml, /newsroom/i, 'no remaining newsroom wording');
    const data = [...page.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
    const org = data.find(d => d['@type'] === 'NewsMediaOrganization');
    assert.ok(org, 'the NewsMediaOrganization classification stays');
    assert.equal(org['@id'], 'https://restoring-democracy.org/#organization');
    assert.equal(org.founder['@id'], 'https://restoring-democracy.org/team/#timothy-c-tucker');
    assert.ok(data.some(d => d['@type'] === 'WebSite'));
  },

  'the masthead is text only, with both dates under the introduction'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button, a').length, 0);
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(text(h1), 'Privacy Policy');
    assert.equal(h1.getAttribute('class'), home.querySelector('header.home-masthead h1').getAttribute('class'));
    const paras = [...masthead.querySelectorAll('p')];
    assert.equal(text(paras[0]), 'How we collect, use, and protect your information');
    assert.equal(text(paras[1]), 'Effective Date: February 10, 2026 · Last Updated: December 12, 2026');
    assert.deepEqual([...paras[1].querySelectorAll('time')].map(t => t.getAttribute('datetime')), ['2026-02-10', '2026-12-12']);
    assert.equal(paras[1].getAttribute('class'), 'policy-dates');
  },

  'all 16 sections keep their ids, order and title-case headings'() {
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
    // The page's own headings: the masthead and the policy. (The shared
    // footer's headings are checked against Team's footer above.)
    const headings = [...page.querySelectorAll('header.home-masthead h1, main h2, main h3, main h4, main h5, main h6')];
    let last = 0;
    for (const h of headings) {
      const level = Number(h.tagName[1]);
      assert.ok(level <= last + 1, `${text(h)} skips a level`);
      last = level;
      const words = text(h).replace(/^[\d.]+\s+/, '').split(/\s+/);
      words.forEach((word, i) => {
        const bare = word.replace(/^[("]+|[)",.:]+$/g, '');
        if (!/^[a-z]/.test(bare)) return;
        assert.ok(i > 0 && SMALL_WORDS.has(bare), `"${text(h)}": "${word}" should be capitalized`);
      });
    }
    const h4s = [...main.querySelectorAll('h4')].map(text);
    assert.deepEqual(h4s, ['Main RDP Website', 'Substack-Hosted Investigations Subdomain', 'Google Analytics on the Investigations Subdomain']);
    for (const h of main.querySelectorAll('h4')) {
      let prev = h.previousElementSibling;
      while (prev && prev.tagName !== 'H3') prev = prev.previousElementSibling;
      assert.equal(text(prev), '3.2 Information Collected Automatically');
    }
  },

  'the source-protection callout and Minimizing Source Data read as approved'() {
    const callout = main.querySelector('section.policy-callout');
    assert.ok(callout === main.querySelector('section'), 'the callout comes first');
    assert.equal(text(callout.querySelector('h2')), 'Our Commitment to Source Protection');
    const [first, second] = [...callout.querySelectorAll('p')].map(text);
    assert.ok(first.startsWith('Protecting confidential sources is fundamental to our work as an independent investigative publication. We do not voluntarily disclose the identity of a confidential source.'));
    assert.match(first, /we will challenge it to the fullest extent permitted by law and seek to disclose only what is legally required/);
    assert.match(first, /We use encrypted communication channels, minimize the data we collect/);
    assert.equal(text(callout.querySelector('h3')), 'Minimizing Source Data');
    assert.equal(second, 'We deliberately exclude our Secure Tips page from audience measurement and readership analytics. We have no editorial or commercial interest in identifying individuals who visit that page. Our infrastructure providers may process limited technical information necessary for website delivery and security. We do not use that information to identify or profile prospective sources.');
    assert.equal(callout.querySelector('h3 + p a').getAttribute('href'), '/secure-tips/');
    assert.doesNotMatch(text(main), /guarantee(d)? (anonymity|confidentiality)|zero log|no logs|absolute anonymity/i);
  },

  'analytics disclosures keep their distinctions, with the GoatCounter exclusion stated once'() {
    const all = text(main);
    const sentence = 'GoatCounter is excluded from our Secure Tips page and other designated sensitive pages.';
    assert.equal(all.split(sentence).length - 1, 1);
    const h3 = [...main.querySelectorAll('h3')].find(h => text(h).startsWith('3.2'));
    let el = h3.nextElementSibling, block = '';
    while (el && el.tagName !== 'H3') { block += ' ' + text(el); el = el.nextElementSibling; }
    assert.ok(block.includes(sentence), 'in Section 3.2');
    for (const phrase of ['cookieless aggregate measurement', 'Netlify and Cloudflare may process technical information', 'cf_clearance',
      'Substack states that it acts as a data controller', 'first-party analytics cookies such as _ga', 'jsDelivr', 'cdnjs.cloudflare.com',
      'It is not loaded on sensitive source-protection or other operational pages', "Google's Analytics opt-out browser add-on"]) {
      assert.ok(all.includes(phrase), phrase);
    }
    // The route stays on the analytics audit's exclusion list.
    assert.match(read('scripts', 'audit_analytics.py'), /"secure-tips\/": /);
  },

  'Section 10 recommends Signal, and the tip email is offered for low-risk tips only'() {
    const s = sectionText('source-protection');
    assert.ok(s.includes(`For sensitive information, we recommend Signal (username: ${SIGNAL_USERNAME}). Standard email is not end-to-end encrypted. For additional guidance on contacting us and protecting your identity, visit our Secure Tips page.`));
    const section = page.getElementById('source-protection').closest('section');
    assert.ok([...section.querySelectorAll('a')].some(a => a.getAttribute('href') === '/secure-tips/' && text(a) === 'Secure Tips'));
    const mail = section.querySelector(`a[href="mailto:${TIP_EMAIL}"]`);
    assert.ok(mail && text(mail) === TIP_EMAIL);
    assert.match(text(mail.closest('li')), /^Low-risk tips by email:/);
    assert.doesNotMatch(text(main), /encrypted email/i, 'the Passmail address is never called encrypted email');
    // Proton Mail is not named pending the publisher's confirmation.
    assert.ok(sectionText('security').includes('Use of encrypted communication tools, including Signal, for sensitive editorial correspondence.'));
    assert.doesNotMatch(text(main), /Proton/);
    // Original records: preserve them, ask first; no public Wi-Fi advice.
    assert.ok(s.includes('Protecting original records: Original files and metadata may be important evidence and may also reveal your identity. Preserve original materials. If sharing a document could put you at risk, contact us through Signal before transferring it.'));
    assert.doesNotMatch(text(main), /Wi-Fi|dedicated device|identifying metadata when possible/i);
    assert.ok(sectionText('contact').includes(`Signal: ${SIGNAL_USERNAME}`));
    assert.ok(sectionText('contact').includes('please use Signal rather than standard email or phone'));
    assert.equal(text(main).match(/restoredemocracy\.\d+/g).every(u => u === SIGNAL_USERNAME), true);
  },

  'Cloudflare Web Analytics is disclosed conditionally in 3.2 and 6, apart from security processing'() {
    const all = text(main);
    assert.ok(all.includes('Cloudflare Web Analytics: Where enabled, Cloudflare Web Analytics provides aggregate measurement of page views and page performance on main-site pages. This is readership measurement, separate from the security and delivery processing described below. It is not used on our Secure Tips page, and RDP does not use it to identify or profile readers.'));
    const third = sectionText('third-party');
    assert.ok(third.includes("Cloudflare Web Analytics (Cloudflare privacy policy) — Where enabled, provides aggregate page-view and performance measurement on main-site pages, separate from Cloudflare's security and delivery services. It is not used on our Secure Tips page."));
    // Precursor stays disclosed as security processing.
    assert.ok(all.includes('Cloudflare Precursor: When enabled, Cloudflare may inject a client-side security script'));
    // The disclosure enables nothing: no Cloudflare beacon is loaded by this page.
    assert.doesNotMatch(pageHtml, /cloudflareinsights|beacon\.min\.js/);
  },

  'contact and partnership forms: externally hosted by Tally, not for confidential tips'() {
    const item = [...main.querySelectorAll('li')].find(li => text(li).startsWith('Contact and partnership forms:'));
    assert.ok(item, 'Section 3.1 describes the forms');
    assert.equal(text(item), 'Contact and partnership forms: Some pages link to contact and partnership forms hosted externally by Tally. We receive the information you choose to submit, such as your name and contact details, organizational affiliation, a description of your inquiry, and anything else you provide. These forms are not suitable for confidential tips; sensitive sources should use the guidance on our Secure Tips page.');
    assert.equal(item.querySelector('a').getAttribute('href'), '/secure-tips/');
    assert.doesNotMatch(text(main), /contact form on our website/);
    const tally = [...page.getElementById('third-party').closest('section').querySelectorAll('li')].find(li => text(li).startsWith('Tally'));
    assert.ok(tally, 'Tally is listed in Section 6');
    assert.equal(tally.querySelector('a').getAttribute('href'), 'https://tally.so/help/privacy-policy');
    assert.equal(tally.querySelector('a').getAttribute('rel'), 'noopener noreferrer');
    assert.equal(page.querySelectorAll('form, iframe').length, 0, 'the forms are linked, not embedded');
  },

  'retention of correspondence and source communications reads as approved'() {
    const s = sectionText('data-retention');
    assert.ok(s.includes('Correspondence and editorial records: We limit the retention of correspondence and source materials to legitimate editorial, research, verification, archival and legal needs. We take reasonable steps to protect sensitive information and minimize unnecessary retention of identifying information.'));
    assert.ok(s.includes('Source communications: Communications from confidential sources are handled with the highest level of care. We store such communications using encrypted methods and retain them only as long as those needs require.'));
  },

  'the California summary lists the rights, conditionally, without asserting coverage'() {
    const s = sectionText('state-laws');
    assert.ok(s.includes('Where applicable, California residents have the right to: know what personal information we collect and how it is used; request deletion of personal information; correct inaccurate personal information; opt out of the sale or sharing of personal information (we do not sell personal data); limit the use and disclosure of sensitive personal information; and not be discriminated against for exercising these rights.'));
    assert.doesNotMatch(s, /we (are|is) (subject to|covered by)|thresholds|certif|fully compliant/i);
    assert.ok(sectionText('who-we-are').includes('with a focus on accountability reporting and civic systems analysis'));
  },

  'the disclosures the policy must keep are all still there'() {
    const all = text(main);
    for (const phrase of [
      'We will respond within 45 days (or sooner where required by law).',
      'We will never sell your personal information.',
      'not directed at children under the age of 13',
      'may process information in the United States and other jurisdictions',
      'we cannot guarantee absolute security',
      'For significant changes that affect how we handle personal data, we will provide notice through our website or newsletter.',
      'California Privacy Request',
      "Iowa's Consumer Data Protection Act",
      'We retain your email address for as long as you are subscribed.',
      'Communications from confidential sources are handled with the highest level of care.',
      "We will invoke available reporter's privilege protections and shield law provisions",
      'Source identities are known only to the editor directly handling the investigation.',
      'Tailwind CSS and brand fonts',
    ]) assert.ok(all.includes(phrase), phrase);
    const mailto = [...main.querySelectorAll(`a[href="mailto:${COMPLIANCE}"]`)];
    assert.equal(mailto.length, 6, 'the compliance address in Sections 11, 12 and 14 (three times) and 16');
    assert.equal(main.querySelector('a[href^="tel:"]'), null, 'the general telephone number was retired in December 2026');
    assert.equal(main.querySelectorAll('dl.policy-summary > div').length, 4);
  },

  'the whole wordmark is one home link, and the vault shortcut is not on this page'() {
    const links = page.querySelectorAll('nav.nav-bar a.site-brand');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute('href'), '/');
    assert.equal(links[0].querySelector('img').getAttribute('alt'), "Restoring Democracy's Promise home", 'one accessible name, from the artwork');
    assert.equal(page.querySelectorAll('nav.nav-bar .home-brand-shutter, nav.nav-bar button.home-brand-shutter').length, 0);
    const t = load();
    const img = t.link.querySelector('img');
    assert.equal(t.click(t.link), false);
    for (let i = 0; i < 6; i++) assert.equal(t.click(img), false, 'quick repeated taps stay plain link activations');
    assert.equal(t.click(t.link, { metaKey: true }), false);
    assert.equal(t.location.href, PAGE_URL);
    assert.doesNotMatch(pageJs, /vault|main-logo/);
    assert.doesNotMatch(pageHtml, /vault\.html|id="main-logo"/);
    assert.match(read('assets', 'js', 'pages', 'home.js'), /vault\.html/, 'the homepage keeps it');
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
    // No other third-party resource: every link, image and stylesheet the
    // page loads is same-origin.
    for (const el of page.querySelectorAll('link[href], img[src], source[srcset]')) {
      const url = el.getAttribute('href') || el.getAttribute('src') || el.getAttribute('srcset');
      const rel = el.getAttribute('rel') || '';
      if (/canonical|alternate/.test(rel)) continue;
      assert.ok(url.startsWith('/'), `${url} is same-origin`);
    }
    assert.equal(page.querySelectorAll('form, iframe').length, 0);
    assert.doesNotMatch(pageJs, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|document\.cookie|readText/);
  },

  'the mobile menu opens, closes, closes on Escape, and is inert while closed'() {
    const t = load();
    assert.deepEqual(t.menuState(), { open: false, inert: true, hidden: 'true', expanded: 'false' });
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
    let t = load({ href: `${PAGE_URL}?ref=x#cookies`, share: async data => { shared.push(data); } });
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

    t = load({ href: `${PAGE_URL}?utm=1#cookies` });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), `Sharing is not available here. Copy this link: ${PAGE_URL}`);
    assert.equal(t.selected.length, 1);
    assert.equal(t.prompts.length, 0);
    t.key('Escape');
    assert.equal(t.status(), '');
  },

  'mixed caches: versioned script for this page, the previous script frozen'() {
    assert.ok(page.querySelector(`script[src="${PAGE_SCRIPT}"]`));
    assert.equal(page.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.doesNotMatch(pageHtml, /privacy-policy(-v2)?\.js\?/, 'no query-string cache busting');
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256);
  },

  'a cached copy of the previous page still works with the script it loads'() {
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs });
    t.click(t.toggle);
    assert.equal(t.toggle.getAttribute('aria-expanded'), 'true');
    t.click(t.menu.querySelector('a'));
    assert.equal(t.menu.classList.contains('open'), false);
    assert.equal(t.click(t.link.querySelector('img')), false);
  },

  'the Markdown companion scope is unchanged and there is no /privacy/ duplicate'() {
    assert.doesNotMatch(read('scripts', 'build_markdown.js'), /privacy/);
    assert.equal(fs.existsSync(path.join(root, 'privacy')), false);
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
