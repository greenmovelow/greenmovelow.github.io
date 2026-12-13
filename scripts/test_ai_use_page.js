// Regression tests for the AI Use & Editorial Principles page: its header,
// reading surface, structure, the approved and preserved wording, and its
// scripts.
//
// /ai-use/ carries the Privacy Policy's header and the Team page's footer
// (with this page marked current): the same markup, and the same rules in
// its own inline <style> (the stylesheet is cached separately from the HTML,
// so the page ships what it needs). These tests compare the committed
// ai-use/index.html with the committed privacy-policy/index.html and
// team/index.html, and run the real /assets/js/pages/ai-use-v2.js:
//   1. The header markup is the Privacy Policy's, control for control; the
//      footer is Team's with this page current.
//   2. Every rule the page shares with the Privacy Policy is identical.
//   3. Title, canonical, metadata, structured data (version 4, modified
//      December 13, 2026, published August 9, 2026) and the homepage's
//      publishingPrinciples link are consistent.
//   4. The masthead shows the effective date, version and last update.
//   5. All twelve sections keep their ids, in order, under title-case
//      headings; the contents list links to each; no duplicate ids.
//   6. The opening statement and At a Glance read as approved, and the
//      policy's substantive principles are still there.
//   7. Permitted and prohibited uses are two labelled lists, every item kept.
//   8. The whole wordmark is one link home; no vault shortcut.
//   9. Scripts: actions.js, the versioned page script and GoatCounter only.
//  10. The mobile menu, canonical-only sharing and mixed caches.
//  11. The Markdown companion carries the policy and no interface text.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:ai-use
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const pageHtml = read('ai-use', 'index.html');
const privacyHtml = read('privacy-policy', 'index.html');
const teamHtml = read('team', 'index.html');
const homeHtml = read('index.html');
const markdown = read('ai-use', 'index.md');
const PAGE_URL = 'https://restoring-democracy.org/ai-use/';
const PAGE_TITLE = "AI Use & Editorial Principles | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/ai-use-v3.js';
const pageJs = read('assets', 'js', 'pages', 'ai-use-v3.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/ai-use-v2.js';
const PREV_SHA256 = 'f5490adbe20b9607c09154292cbd5e09fd225d70f2e8bd3b364d1ebf3ee61dc2';
const prevJs = read('assets', 'js', 'pages', 'ai-use-v2.js');
// The previous page's script, frozen: cached copies of the previous page
// still load it from this path. Change it only by adding a new versioned file.
const LEGACY_SCRIPT = '/assets/js/pages/ai-use.js';
const LEGACY_SHA256 = 'bd1d09d6ba2781ed0a2b8732537d9ff869cf06854648b34e98249a03503d3a22';
const legacyJs = read('assets', 'js', 'pages', 'ai-use.js');
const actionsJs = read('assets', 'js', 'actions.js');

const DESCRIPTION = 'How Restoring Democracy’s Promise uses AI in investigative reporting, with human verification, source protection, meaningful disclosure, and editorial accountability.';
const SECTIONS = [
  ['human-led', 'Human-Led, Original Reporting'],
  ['tool', 'AI Is a Tool'],
  ['why-we-use-it', 'Why We Use It'],
  ['counterpower', 'Computationally Assisted Counterpower'],
  ['authority', 'Assistance Is Not Authority'],
  ['evidence', 'Evidence Over Detection'],
  ['automated-judgment', 'The Danger of Automated Judgment'],
  ['permitted-uses', 'Permitted and Prohibited Uses'],
  ['sources-privacy', 'Sources, Privacy & Sensitive Information'],
  ['authorship-disclosure', 'Authorship, Synthetic Media & Disclosure'],
  ['costs-limitations', 'Costs, Limitations & Continuous Review'],
  ['commitment', 'Our Commitment'],
];
const PERMITTED = [
  'organizing and searching large document collections;',
  'comparing records and identifying potential contradictions;',
  'summarizing technical or legal material for further human review;',
  'assisting with data analysis, coding, calculations, and visualization;',
  'developing research questions and investigative leads;',
  'suggesting outlines, headlines, explanatory language, or draft passages;',
  'editing for clarity, grammar, structure, and accessibility;',
  'testing our own reasoning by generating competing explanations or identifying weaknesses in an argument.',
];
const PROHIBITED = [
  'treat AI output as evidence simply because a model produced it;',
  'permit an AI system to independently determine what is true, whom to accuse, what evidence is sufficient, or what should be published;',
  'publish fabricated quotations, invented sources, nonexistent documents, or synthetic factual claims;',
  'publish citations that have not been independently verified.',
];
const GLANCE = [
  'Our reporting is human-led. AI can assist our work; it does not decide what we report.',
  'We verify consequential factual claims against original records or reliable sources.',
  'AI-generated output is not treated as evidence by itself.',
  'We protect confidential sources and sensitive information.',
  'We do not use AI to fabricate reporting, impersonate sources, or mislead readers.',
  'Humans retain editorial responsibility, including responsibility for corrections.',
];

// The AI Use page as it was before: the square logo and "RDP" text inside
// the home link, and a menu that is not inert. It loads the legacy script.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><head><link rel="canonical" href="${PAGE_URL}"><title>${PAGE_TITLE}</title></head><body>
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
const all = () => text(main);
const sectionText = id => text(page.getElementById(id).closest('section'));
const CLOSED = { open: false, inert: true, hidden: 'true', expanded: 'false' };
const OPEN = { open: true, inert: false, hidden: 'false', expanded: 'true' };
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor', 'of', 'on', 'or', 'the', 'to']);

// DOM nodes are compared with === inside assert.ok: a failed assert.equal on
// two nodes tries to print the whole document and exhausts memory.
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
    assert.equal(mine.querySelectorAll('[aria-current]').length, 0, 'AI Use is not a header item');
    assert.deepEqual(shape(mine), shape(privacy.querySelector('nav.nav-bar')));
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(page), spacer(privacy), 'the spacer under the fixed header');
    const skip = doc => shape(doc.querySelector('a.skip-link'));
    assert.deepEqual(skip(page), skip(privacy), 'the same skip link');
    assert.ok(page.getElementById('main-content'), 'the skip link has a target');
  },

  'the footer is the Team footer, with this page marked current'() {
    const mine = page.querySelector('footer').cloneNode(true);
    const current = mine.querySelectorAll('[aria-current]');
    assert.equal(current.length, 1);
    assert.equal(current[0].getAttribute('href'), '/ai-use/');
    current[0].removeAttribute('aria-current');
    assert.deepEqual(shape(mine), shape(team.querySelector('footer')));
    assert.match(text(page.querySelector('footer')), /webmaster@restoring-democracy\.org/);
  },

  'every rule shared with the Privacy Policy is identical, and every page class has a rule'() {
    const mine = inlineRules(pageHtml);
    const theirs = inlineRules(privacyHtml);
    const shared = [...mine.keys()].filter(key => theirs.has(key));
    assert.ok(shared.length >= 60, `expected the Privacy Policy's rules, found ${shared.length}`);
    for (const key of shared) assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from the Privacy Policy`);
    // Only the Privacy Policy's summary list and contact block are left behind.
    assert.deepEqual([...theirs.keys()].filter(key => !mine.has(key)), ['|.policy-summary', '|.policy-summary > div', '|.policy-summary dt', '|.policy-body .policy-summary dd', '|.policy-contact', '|.policy-body p.policy-note']);
    assert.ok(![...mine.keys()].some(key => !key.startsWith('@media print|') && /\.nav-bar|\.h-16/.test(key)), 'the header is not restyled');
    const body = pageHtml.slice(pageHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    for (const name of [...used].filter(c => /^(policy|footer|site|share)-/.test(c) && !['footer-tooltip', 'site-brand'].includes(c))) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
    assert.doesNotMatch(pageHtml, /text-transform:\s*capitalize/, 'capitalization is in the HTML, not CSS');
    const own = pageHtml.slice(pageHtml.indexOf('<header class="'), pageHtml.indexOf('</main>'));
    assert.doesNotMatch(own, /gradient|brand-gold|brand-orange|#d4af37|mono-label/i, 'no gradients, gold, orange or eyebrow labels in the masthead or body');
  },

  'title, canonical, metadata and structured data are consistent'() {
    const meta = sel => page.querySelector(sel).getAttribute('content');
    assert.equal(text(page.querySelector('title')), PAGE_TITLE);
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(page.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    assert.equal(meta('meta[name="robots"]'), 'index,follow');
    assert.equal(page.querySelector('link[rel="alternate"][type="text/markdown"]').getAttribute('href'), '/ai-use/index.md');
    for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      assert.equal(meta(sel), DESCRIPTION, sel);
    }
    const data = [...page.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent));
    const webpage = data.find(d => d['@type'] === 'WebPage');
    assert.equal(webpage.name, 'AI Use & Editorial Principles');
    assert.equal(webpage.headline, 'AI Use & Editorial Principles');
    assert.equal(webpage.description, DESCRIPTION);
    assert.equal(webpage.url, PAGE_URL);
    assert.equal(webpage.datePublished, '2026-08-09');
    assert.equal(webpage.dateModified, '2026-12-13');
    assert.equal(webpage.version, '4');
    assert.equal(webpage.publisher['@type'], 'NewsMediaOrganization');
    assert.equal(webpage.publisher['@id'], 'https://restoring-democracy.org/#organization');
    assert.equal(webpage.publisher.correctionsPolicy, 'https://restoring-democracy.org/corrections/');
    assert.equal(webpage.isPartOf.url, 'https://restoring-democracy.org/');
    assert.ok(data.some(d => d['@type'] === 'WebSite'));
    // The homepage still names this page as its publishing principles.
    const homeOrg = [...parseHTML(homeHtml).document.querySelectorAll('script[type="application/ld+json"]')]
      .map(s => JSON.parse(s.textContent)).flatMap(d => d['@graph'] || [d]).find(d => d.publishingPrinciples);
    assert.equal(homeOrg.publishingPrinciples, PAGE_URL);
    // The publisher is the homepage's organization entity, and agrees with it.
    assert.equal(homeOrg['@id'], webpage.publisher['@id']);
    for (const key of Object.keys(webpage.publisher)) {
      assert.deepEqual(webpage.publisher[key], homeOrg[key], `publisher.${key} matches the homepage organization`);
    }
  },

  'the masthead is text only, with the effective date, version and last update'() {
    const masthead = page.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button, a').length, 0);
    assert.equal(page.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(text(h1), 'AI Use & Editorial Principles');
    assert.equal(h1.getAttribute('class'), privacy.querySelector('header.home-masthead h1').getAttribute('class'));
    const paras = [...masthead.querySelectorAll('p')];
    assert.equal(paras.length, 2, 'no eyebrow label');
    assert.equal(text(paras[0]), 'How we use artificial intelligence and computational tools in investigative reporting while maintaining human editorial responsibility.');
    assert.equal(text(paras[1]), 'Effective Date: August 9, 2026 · Version 4 · Last Updated: December 13, 2026');
    assert.deepEqual([...paras[1].querySelectorAll('time')].map(t => t.getAttribute('datetime')), ['2026-08-09', '2026-12-13']);
    assert.equal(paras[1].getAttribute('class'), 'policy-dates');
    assert.doesNotMatch(pageHtml, /Editorial Standards<\/p>|Statement of Principles on Artificial Intelligence/);
  },

  'all twelve sections keep their ids, order and title-case headings, with no duplicate ids'() {
    const h2s = [...main.querySelectorAll('section.policy-section > h2')];
    assert.deepEqual(h2s.map(h => [h.id, text(h)]), SECTIONS);
    for (const h of h2s) assert.ok(h.closest('section').getAttribute('aria-labelledby') === h.id);
    const ids = [...page.querySelectorAll('[id]')].map(el => el.id);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], 'duplicate ids');
    assert.equal(page.querySelectorAll('#commitment').length, 1);
    assert.ok(page.getElementById('commitment').closest('section.policy-section'), '#commitment is still Our Commitment');
  },

  'the table of contents matches the headings and every link resolves'() {
    const toc = main.querySelector('nav.policy-toc');
    assert.equal(text(toc.querySelector('h2')), 'Table of Contents');
    const links = [...toc.querySelectorAll('ol > li > a')];
    assert.deepEqual(links.map(a => [a.getAttribute('href'), text(a)]), SECTIONS.map(([id, title]) => [`#${id}`, title]));
    assert.ok(main.querySelector('details') === null, 'nothing is hidden in an accordion');
    for (const a of page.querySelectorAll('a[href^="#"]')) {
      assert.ok(page.getElementById(a.getAttribute('href').slice(1)), `${a.getAttribute('href')} resolves`);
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
      text(h).split(/\s+/).forEach((word, i) => {
        const bare = word.replace(/^[("]+|[)",.:]+$/g, '');
        if (!/^[a-z]/.test(bare)) return;
        assert.ok(i > 0 && SMALL_WORDS.has(bare), `"${text(h)}": "${word}" should be capitalized`);
      });
    }
  },

  'the opening statement and At a Glance read as approved'() {
    const callout = main.querySelector('section.policy-callout');
    assert.ok(callout === main.querySelector('section'), 'the statement comes first');
    assert.equal(text(callout.querySelector('h2')), 'Human Editorial Responsibility');
    assert.equal(text(callout.querySelector('p')), 'Journalists are responsible for every investigation we publish. Artificial intelligence can assist with research, analysis, and production. Editorial judgment, factual verification, publication decisions, and responsibility for corrections remain with us.');
    const glance = main.querySelector('section.policy-glance');
    assert.ok(glance.previousElementSibling === callout && glance.nextElementSibling === main.querySelector('nav.policy-toc'));
    assert.equal(text(glance.querySelector('h2')), 'At a Glance');
    assert.deepEqual([...glance.querySelectorAll('li')].map(text), GLANCE);
  },

  'permitted and prohibited uses: two labelled lists, every item kept'() {
    const groups = [...page.getElementById('permitted-uses').closest('section').querySelectorAll('.policy-uses')];
    assert.equal(groups.length, 2);
    const [permitted, prohibited] = groups;
    assert.equal(text(permitted.querySelector('h3')), 'Permitted Uses');
    assert.equal(text(permitted.querySelector('p')), 'Permitted uses may include:');
    assert.deepEqual([...permitted.querySelectorAll('li')].map(text), PERMITTED);
    assert.equal(text(prohibited.querySelector('h3')), 'Prohibited Uses');
    assert.equal(text(prohibited.querySelector('p')), 'We do not:');
    assert.deepEqual([...prohibited.querySelectorAll('li')].map(text), PROHIBITED);
    assert.equal(page.querySelectorAll('main table').length, 0, 'no tables');
    assert.ok(sectionText('permitted-uses').endsWith('AI may suggest. Humans decide.'));
  },

  'Computationally Assisted Counterpower keeps its heading and argument'() {
    const s = sectionText('counterpower');
    for (const phrase of ['Our stance is one of computationally assisted counterpower.',
      'Institutions will continue to harness computational power. Journalism should have the tools to investigate those institutions.',
      'disarm themselves of technology',
      'The answer is transparency, access, accountability, verification, and democratic control of technology.']) {
      assert.ok(s.includes(phrase), phrase);
    }
  },

  'the policy keeps its substantive principles'() {
    const t = all();
    for (const phrase of [
      'Every investigation published by Restoring Democracy’s Promise is directed, independently verified, edited, and approved by a human journalist.',
      'Investigative leads may originate from public records, confidential sources, reader submissions, original research, or computational analysis.',
      'Whatever the origin of a lead, the investigation itself—its questions, evidence, conclusions, sourcing, framing, and final publication decision—is our original work.',
      'to serve the public',
      'Investigative journalism becomes “slop.”',
      'Computationally Assisted Counterpower',
      'We do not publish autonomous AI journalism. We publish human journalism that may use modern computational tools.',
      'The public should not be expected to face those institutions armed with nothing more than pen and paper',
      'The final work is human-directed, human-edited, human-approved, and human-accountable.',
      'We differentiate documented fact from inference.',
      'We correct our work if we’re given evidence that we’re wrong.',
      'AI detection is not truth detection.',
      'A detector score cannot establish whether reporting is accurate, original, properly sourced, plagiarized, or false.',
      'Plagiarism is an attribution and provenance problem, not an AI-detection problem',
      'Does the byline represent a human who stands behind the work?',
      'regardless of what an AI-detection meter says about the prose',
      'Citizens become risk scores.',
      'RDP evaluates whether information should be submitted to an external AI system based on its sensitivity, the purpose of the analysis, the privacy implications, and the protections available.',
      'Sensitive material is not submitted to third-party systems unless we determine that the available privacy, retention, and security protections are appropriate for the material involved.',
      'AI convenience does not override source protection.',
      'We will never knowingly expose confidential source identities or sensitive unpublished material',
      'That assistance does not transfer authorship or editorial responsibility to the machine.',
      'No AI output is published automatically. Every article is reviewed, edited, fact-checked against the available evidence, and approved by a human.',
      'we will clearly identify it whenever a reasonable reader could mistake it for a real photograph, event, person, document, or piece of evidence',
      'We will not use synthetic media to fabricate evidence or deceptively portray a real person',
      'When AI plays a materially significant role in an investigation or presentation, we will disclose that role',
      'When AI-assisted analysis materially contributes to a published finding, methodology, or presentation, we explain the nature of that assistance and how the results were independently evaluated.',
      'Routine assistance with spelling, formatting, accessibility, or administrative tasks generally does not require a separate disclosure.',
      'Human editorial responsibility extends to datasets, statistical models, calculations, charts, maps, interactive exhibits, and published code.',
      'We review AI-assisted analytical work for accuracy, methodological soundness, and consistency with the underlying evidence before publication.',
      'They hallucinate.',
      'Large-scale computation requires energy, water, hardware, data centers, and infrastructure.',
      'RDP will revisit these principles as the technology evolves',
      'never treat what a machine tells us as evidence unless it is independently verified against the underlying records, data, sources, or other evidence;',
      'Trust us in proportion to the evidence we provide.',
    ]) assert.ok(t.includes(phrase), phrase);
    const related = text(main.querySelector('aside.policy-related'));
    assert.ok(related.startsWith('Related Standards This statement sits alongside our corrections and updates policy'));
    assert.deepEqual([...main.querySelectorAll('aside.policy-related a')].map(a => a.getAttribute('href')), ['/corrections/', '/about/', '/privacy-policy/']);
    assert.ok(main.querySelector('a[href="/analytics/"]'), 'the analytics practice link');
    assert.doesNotMatch(t, /DNA of Restoring|Our view is straightforward|Sure, a classifier/, 'removed rhetorical lines stay out');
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
    let t = load({ href: `${PAGE_URL}?ref=x#counterpower`, share: async data => { shared.push(data); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(JSON.parse(JSON.stringify(shared)), [{ title: PAGE_TITLE, url: PAGE_URL }]);
    assert.equal(t.status(), 'Shared successfully.');

    const copied = [];
    t = load({ href: `${PAGE_URL}#commitment`, clipboard: async url => { copied.push(url); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');

    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    t = load({ share: async () => { throw abort; }, clipboard: async () => { throw new Error('should not copy after a cancel'); } });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), '', 'a cancelled share says nothing');

    t = load({ href: `${PAGE_URL}?utm=1#evidence` });
    await vm.runInNewContext('shareThisPage()', t.context);
    await t.settle();
    assert.equal(t.status(), `Sharing is not available here. Copy this link: ${PAGE_URL}`);
    assert.equal(t.selected.length, 1);
    assert.equal(t.prompts.length, 0);
  },

  'mixed caches: versioned script for this page, the previous script frozen'() {
    assert.equal(page.querySelectorAll(`script[src="${LEGACY_SCRIPT}"]`).length, 0);
    assert.doesNotMatch(pageHtml, /ai-use(-v2)?\.js\?/, 'no query-string cache busting');
    assert.equal(crypto.createHash('sha256').update(legacyJs).digest('hex'), LEGACY_SHA256);
  },

  'a cached copy of the previous page still works with the script it loads'() {
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs });
    t.click(t.toggle);
    assert.equal(t.toggle.getAttribute('aria-expanded'), 'true');
    t.click(t.menu.querySelector('a'));
    assert.equal(t.menu.classList.contains('open'), false);
  },

  'the Markdown companion carries the policy and no interface text'() {
    assert.ok(markdown.startsWith(`---\ntitle: "${PAGE_TITLE}"\ndescription: "${DESCRIPTION}"\ncanonical: "${PAGE_URL}"\n---`));
    assert.ok(markdown.includes('# AI Use & Editorial Principles'));
    assert.match(markdown, /Effective Date: August 9, 2026\s+·\s+Version 4\s+·\s+Last Updated: December 13, 2026/);
    for (const [, title] of SECTIONS) assert.ok(markdown.includes(`## ${title}`), title);
    for (const item of [...PERMITTED, ...PROHIBITED, ...GLANCE]) assert.ok(markdown.includes(item), item);
    assert.ok(markdown.includes('Trust us in proportion to the evidence we provide.'));
    for (const phrase of [
      'Investigative leads may originate from public records, confidential sources, reader submissions, original research, or computational analysis.',
      'Human editorial responsibility extends to datasets, statistical models, calculations, charts, maps, interactive exhibits, and published code.',
      'Routine assistance with spelling, formatting, accessibility, or administrative tasks generally does not require a separate disclosure.',
    ]) assert.ok(markdown.includes(phrase), phrase);
    assert.ok(markdown.includes('](https://restoring-democracy.org/analytics/)'));
    assert.doesNotMatch(markdown, /Skip to main content|Share this page|Back to top|Browse Investigations|Subscribe|Editorial Standards\n/i);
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
