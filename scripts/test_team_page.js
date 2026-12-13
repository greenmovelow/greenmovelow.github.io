// Regression tests for the Team page's shared header, reading surface and
// page script.
//
// /team/ carries the homepage's header and the About page's reading surface:
// the same markup, and the same rules in its own inline <style> (the
// stylesheet is cached separately from the HTML, so the page ships what it
// needs). These tests compare the committed team/index.html with the committed
// index.html and about/index.html, and run the real
// /assets/js/pages/team-v4.js against the page:
//   1. The header markup matches the homepage's, control for control. The
//      only differences allowed are the wordmark (one home link here), the
//      homepage-relative Standards link (/#standards) and aria-current on
//      Team.
//   2. The header and masthead rules match the homepage's, and the footer,
//      reading-surface, share and focus rules match the About page's.
//   3. The wordmark appears once, in the header; the masthead is text only.
//   4. The title, canonical, social titles and structured data are intact.
//   5. The page says what was approved: the masthead sentence, the two
//      renamed headings, the two biography edits, and everything else kept.
//   6. The whole wordmark is one link to the homepage. The five-activation
//      shortcut belongs to the homepage alone: this page has no shutter
//      button, and no number of taps on the mark does anything but go home.
//   7. The hamburger opens and closes the mobile menu.
//   8. The header share controls work: native share, clipboard fallback,
//      and a status message in a polite live region.
//   9. Mixed caches: HTML and JavaScript are cached separately, so the page
//      loads its script from a versioned path (team-v4.js) and the earlier
//      scripts stay, frozen, at their paths (team-v2.js, team.js) for cached
//      copies of the earlier pages. Each page asks only for the script
//      written for it.
//
// navigator.share and the clipboard are always mocks. Nothing here makes a
// network request.
//
// Run: npm run test:team
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const teamHtml = read('team', 'index.html');
const homeHtml = read('index.html');
const aboutHtml = read('about', 'index.html');
const PAGE_URL = 'https://restoring-democracy.org/team/';
const PAGE_TITLE = "Team | Restoring Democracy's Promise";
const PAGE_SCRIPT = '/assets/js/pages/team-v4.js';
const teamJs = read('assets', 'js', 'pages', 'team-v4.js');
// The previous generation of this page's script (before the back-to-top accessibility
// pass). Frozen, like the older ones: cached copies of the previous page still ask for it.
const PREV_SCRIPT = '/assets/js/pages/team-v3.js';
const PREV_SHA256 = 'd7667e7415bf8844362400944bb8c1af13009e2642b02abaa77eb38c44031634';
const prevJs = read('assets', 'js', 'pages', 'team-v3.js');
// The script of the Team page whose wordmark was two controls (a shutter
// button with the five-activation shortcut, and a lettering link). Frozen,
// like the legacy script below.
const V2_SCRIPT = '/assets/js/pages/team-v2.js';
const V2_SHA256 = 'df1320d6bd37f7b36e05b8b42d942555a4a87b88270eb3ba695d693e12fd7acc';
const v2Js = read('assets', 'js', 'pages', 'team-v2.js');
// The script that shipped with the Team page before that. Frozen: browsers and
// the CDN can hold that page for hours after a deploy, and it asks for this path.
const LEGACY_SCRIPT = '/assets/js/pages/team.js';
const LEGACY_SHA256 = 'cba4dac44b3f8dbc256248b648c62a02a4cfc53b9b529b247d8f6a9d7aa46c4f';
const legacyJs = read('assets', 'js', 'pages', 'team.js');
const actionsJs = read('assets', 'js', 'actions.js');

const HOME_NAME = "Restoring Democracy's Promise home";

// The Team page as it was before it took the homepage header: the shutter
// image sits inside the home link, there are no share controls and no
// back-to-top button. It loads the legacy script path.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="${HOME_NAME}"><span>RDP</span></a>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/team/">Team</a></div></nav></body></html>`;

// The Team page of the generation in between: the homepage's two-control
// wordmark and header share controls. It loads team-v2.js.
const TWO_CONTROL_PAGE = `<!DOCTYPE html><html><body>
  <nav class="nav-bar"><div><button type="button" id="main-logo"></button><a href="/"><img alt="${HOME_NAME}"></a></div>
  <button data-action="shareThisPage"></button>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/team/">Team</a></div></nav>
  <p id="share-status"></p><button id="back-to-top"></button></body></html>`;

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
function load({ page = teamHtml, code = teamJs, share, clipboard } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const location = { href: PAGE_URL };
  const window = { addEventListener() {}, scrollY: 0, scrollTo() {}, location };
  const navigator = {};
  if (share) navigator.share = share;
  if (clipboard) navigator.clipboard = { writeText: clipboard };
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
  return {
    document, location, click, context,
    link: document.querySelector('nav a[href="/"]'),
    status: () => document.getElementById('share-status').textContent,
    // Runs pending timers, such as the delay that clears the share message.
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const team = parseHTML(teamHtml).document;
const home = parseHTML(homeHtml).document;
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const main = team.querySelector('main');

const tests = {
  'the previous script generation is frozen and never loaded by this page'() {
    assert.equal(team.querySelectorAll(`script[src="${PREV_SCRIPT}"]`).length, 0);
    assert.ok(!teamHtml.includes(`${PREV_SCRIPT}"`), 'no reference to the previous script anywhere in the page');
    assert.equal(crypto.createHash('sha256').update(prevJs).digest('hex'), PREV_SHA256,
      `${PREV_SCRIPT} is frozen for cached copies of the previous page; put new behaviour in a new versioned file`);
    assert.notEqual(prevJs, teamJs);
  },
  'the header markup is the homepage header, control for control'() {
    const teamNav = team.querySelector('nav.nav-bar').cloneNode(true);
    const homeNav = home.querySelector('nav.nav-bar').cloneNode(true);
    // The two allowed differences, removed before comparing.
    const current = teamNav.querySelectorAll('[aria-current]');
    assert.equal(current.length, 2, 'Team is marked current in the desktop nav and in the mobile menu');
    for (const el of current) {
      assert.equal(el.getAttribute('aria-current'), 'page');
      assert.equal(el.getAttribute('href'), '/team/');
      el.removeAttribute('aria-current');
    }
    const standards = homeNav.querySelectorAll('a[href="#standards"]');
    assert.equal(standards.length, 2, 'the homepage links to its own Standards section twice');
    for (const el of standards) el.setAttribute('href', '/#standards');
    // The wordmark: one home link here, two controls on the homepage. Both
    // draw the same picture at the same size; each is the first item in the
    // header row and is taken out before the rest is compared.
    const mine = teamNav.querySelector('a.site-brand');
    const theirs = homeNav.querySelector('div.home-brand');
    const picture = el => {
      const p = shape(el.querySelector('picture'));
      p.children[1].attrs.class = '(wordmark)';
      return p;
    };
    assert.deepEqual(picture(mine), picture(theirs.querySelector('a.home-brand-link')));
    const classes = el => el.getAttribute('class').split(/\s+/).filter(c => !/^(site|home)-brand$/.test(c)).sort();
    assert.deepEqual(classes(mine), classes(theirs), 'the same layout classes on the mark');
    assert.equal(mine.previousElementSibling, null);
    assert.equal(theirs.previousElementSibling, null);
    mine.remove();
    theirs.remove();
    assert.deepEqual(shape(teamNav), shape(homeNav));
  },

  'the spacer under the fixed header matches the homepage'() {
    const spacer = doc => shape(doc.querySelector('nav.nav-bar').nextElementSibling);
    assert.deepEqual(spacer(team), spacer(home));
    assert.equal(spacer(team).attrs.class, 'h-16 lg:h-[68px]');
  },

  'the header and masthead rules match the homepage'() {
    const mine = inlineRules(teamHtml);
    const theirs = inlineRules(homeHtml);
    const shared = key => /\.home-(nav|masthead)/.test(key);
    const pick = rules => Object.fromEntries([...rules].filter(([key]) => shared(key)).sort());
    assert.ok(Object.keys(pick(theirs)).length >= 6, 'the homepage still defines its header rules inline');
    assert.deepEqual(pick(mine), pick(theirs));
    // The wordmark is drawn at the homepage's size: 2.5rem high, and 2.75rem
    // from 1180px. The homepage's two-control rules are not carried here.
    assert.equal(mine.get('|.site-wordmark'), theirs.get('|.home-wordmark'));
    assert.equal(mine.get('@media (min-width: 1180px)|.site-wordmark'), 'height: 2.75rem;');
    assert.equal(theirs.get('@media (min-width: 1180px)|.home-brand-shutter, .home-brand-link, .home-wordmark'), 'height: 2.75rem;');
    assert.ok(![...mine.keys()].some(key => /\.home-(brand|wordmark)/.test(key)), 'no homepage wordmark rules on this page');
  },

  'the footer, reading-surface, share and focus rules match the About page'() {
    const mine = inlineRules(teamHtml);
    const theirs = inlineRules(aboutHtml);
    // Every rule this page borrows, under About's own selector. Rules whose
    // selector names a .team-* class are this page's own.
    const borrowed = [...mine.keys()].filter(key =>
      !/\.team-/.test(key) && /\.about-|\.footer-|\.home-footer|\.share-toast|\.back-to-top|:focus-visible/.test(key));
    assert.ok(borrowed.length >= 20, `expected the shared rules to be present, found ${borrowed.length}`);
    for (const key of borrowed) {
      assert.ok(theirs.has(key), `"${key}" is not an About rule; give Team-only rules a .team-* selector`);
      assert.equal(mine.get(key), theirs.get(key), `"${key}" has drifted from the About page`);
    }
    const body = teamHtml.slice(teamHtml.indexOf('<body'));
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/)));
    // The deployed stylesheet has none of these classes (apart from the shared
    // footer tooltip), so each one used in the markup needs its rule here.
    for (const name of [...used].filter(c => /^(about|team|footer)-/.test(c) && c !== 'footer-tooltip')) {
      assert.ok([...mine.keys()].some(key => key.includes(`.${name}`)), `.${name} is used in the markup but has no rule on the page`);
    }
  },

  'the page loads the action dispatcher, its own script, and no homepage feed code'() {
    const srcs = [...team.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.deepEqual(srcs, ['/assets/js/actions.js', PAGE_SCRIPT, 'https://gc.zgo.at/count.js']);
    assert.ok(team.querySelector('script[src="/assets/js/actions.js"]').hasAttribute('defer'));
    assert.equal(team.querySelectorAll('script:not([src]):not([type="application/ld+json"])').length, 0, 'no inline JavaScript');
    assert.match(actionsJs, /shareThisPage:\s*function/, 'shareThisPage is a registered action');
  },

  'the wordmark appears once, in the header, and the masthead is text only'() {
    const wordmarks = [...team.querySelectorAll('img')].filter(img => /rdp-wordmark-gold-header/.test(img.getAttribute('src')));
    assert.equal(wordmarks.length, 1, 'drawn once, inside the home link');
    assert.ok(wordmarks[0].closest('nav.nav-bar a[href="/"]'));
    const masthead = team.querySelector('header.home-masthead');
    assert.equal(masthead.querySelectorAll('img, picture, svg, button').length, 0);
    assert.equal(team.querySelectorAll('h1').length, 1);
    const h1 = masthead.querySelector('h1');
    assert.equal(text(h1), 'Editorial Team');
    assert.equal(h1.getAttribute('class'), home.querySelector('header.home-masthead h1').getAttribute('class'));
    assert.doesNotMatch(teamHtml, /Square_logo_transparent/, 'the old square logo is gone from the page');
    assert.equal(main.querySelectorAll('img, picture').length, 0, 'no photograph and no placeholder on the Team page');
  },

  'the title, canonical, social titles and structured data are intact'() {
    const meta = sel => team.querySelector(sel).getAttribute('content');
    assert.equal(team.querySelector('title').textContent, PAGE_TITLE);
    assert.equal(meta('meta[property="og:title"]'), PAGE_TITLE);
    assert.equal(meta('meta[name="twitter:title"]'), PAGE_TITLE);
    assert.equal(team.querySelector('link[rel="canonical"]').getAttribute('href'), PAGE_URL);
    assert.equal(meta('meta[property="og:url"]'), PAGE_URL);
    const graph = JSON.parse(team.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    const page = graph.find(node => node['@type'] === 'WebPage');
    const person = graph.find(node => node['@type'] === 'Person');
    assert.equal(graph.length, 2);
    assert.equal(page.name, PAGE_TITLE);
    assert.equal(page['@id'], `${PAGE_URL}#webpage`);
    assert.deepEqual(page.publisher, { '@id': 'https://restoring-democracy.org/#organization' });
    assert.equal(person['@id'], `${PAGE_URL}#timothy-c-tucker`);
    assert.equal(person.jobTitle, 'Founder and Executive Editor');
    assert.deepEqual(person.worksFor, { '@id': 'https://restoring-democracy.org/#organization' });
    assert.equal(person.sameAs.length, 5);
  },

  'the masthead and headings read as approved'() {
    const intro = team.querySelectorAll('header.home-masthead p');
    assert.equal(intro.length, 1);
    assert.equal(text(intro[0]), 'Restoring Democracy’s Promise is an independent digital publication based in Iowa, investigating surveillance, money in politics, government power, civil rights, immigration, voting rights, and education.');
    assert.deepEqual([...main.querySelectorAll('h2')].map(text),
      ['Editorial Leadership', 'Building the Publication', 'Coverage Areas', 'Credentials & Contact']);
    assert.deepEqual([...main.querySelectorAll('h3')].map(text), [
      'Timothy C. Tucker',
      'Surveillance Systems', 'Dark Money & Influence Networks', 'Government Accountability',
      'Civil Rights & Immigration', 'Voting Rights & Election Systems', 'Church-State & Education',
    ]);
    // Heading levels never skip: h1, then h2 sections, h3 only inside them.
    const levels = [...team.querySelectorAll('h1, h2, h3, h4, h5, h6')].map(h => Number(h.tagName[1]));
    assert.equal(levels[0], 1);
    levels.reduce((prev, level) => { assert.ok(level <= prev + 1, `heading level jumps from ${prev} to ${level}`); return level; });
    assert.equal(team.querySelectorAll('h4, h5, h6').length, 0);
  },

  'the profile keeps its name, title and four paragraphs, with the two approved edits'() {
    const profile = main.querySelector('article.team-profile');
    assert.equal(text(profile.querySelector('h3')), 'Timothy C. Tucker');
    assert.equal(text(profile.querySelector('.team-role')), 'Founder & Executive Editor');
    const paragraphs = [...profile.querySelectorAll('.about-prose p')].map(text);
    assert.equal(paragraphs.length, 4);
    assert.ok(paragraphs[0].startsWith('Timothy C. Tucker is the Founder and Executive Editor of Restoring Democracy’s Promise, an independent digital publication specializing in investigative journalism. His reporting began at the local level, documenting extremist school board candidates,'));
    assert.ok(paragraphs[1].includes('Christian nationalism') && paragraphs[1].includes('dark money networks, model legislation') && paragraphs[1].includes('institutional capture'));
    assert.ok(paragraphs[2].startsWith('Trained as an electrical engineer and a member of Investigative Reporters & Editors,'));
    assert.equal(paragraphs[3], 'Through RDP Analytics, the publication’s research and methods division, he develops interactive data models, network maps, and technical explainers that help the public inspect how power is organized, financed, and deployed.');
    assert.equal(profile.querySelector('.about-prose a').getAttribute('href'), '/analytics/');
    assert.doesNotMatch(text(main) + text(team.querySelector('header.home-masthead')), /newsroom/i);
  },

  'building the publication stays exploratory and keeps the contact form'() {
    const section = [...main.querySelectorAll('section')].find(s => text(s.querySelector('h2')) === 'Building the Publication');
    const paragraphs = section.querySelectorAll('p');
    assert.equal(paragraphs.length, 1);
    assert.equal(text(paragraphs[0]), 'Restoring Democracy’s Promise is exploring nonprofit status and working to expand its independent reporting and research capacity. We are seeking founding board members to help guide that effort, along with potential partners, reporters, editors, researchers and contributors who share our evidence-first public-interest mission. Interested collaborators may contact us.');
    const link = section.querySelector('a');
    assert.equal(link.getAttribute('href'), 'https://tally.so/r/yPDJy6');
    assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  },

  'six coverage areas and five credentials, each with its text and destination'() {
    const areas = main.querySelectorAll('article.team-area');
    assert.equal(areas.length, 6);
    for (const area of areas) {
      assert.ok(area.querySelector('h3') && text(area.querySelector('p')).length > 40);
    }
    const facts = [...main.querySelectorAll('ul.team-facts li')].map(text);
    assert.deepEqual(facts, [
      'Education: B.S. in Electrical Engineering, Iowa State University',
      'Professional Membership: Member, Investigative Reporters & Editors (IRE)',
      'Editorial inquiries: press@restoring-democracy.org',
      'Secure tips: Signal restoredemocracy.01',
      'Muck Rack: Timothy C. Tucker',
    ]);
    assert.deepEqual([...main.querySelectorAll('a')].map(a => a.getAttribute('href')), [
      '/analytics/', 'https://tally.so/r/yPDJy6', 'mailto:press@restoring-democracy.org', 'https://muckrack.com/timothyc-tucker',
    ]);
  },

  'the footer keeps the Team page destinations'() {
    assert.deepEqual([...team.querySelectorAll('footer a')].map(a => a.getAttribute('href')), [
      '/journalism/', '/dream_machine/', '/iowa-doge-pension-privatize/', '/the-god-machine/',
      '/about/', '/team/', '/#standards', '/ai-use/', '/privacy-policy/',
      'mailto:webmaster@restoring-democracy.org',
    ]);
    const footer = text(team.querySelector('footer'));
    for (const line of ['Quantifying the Truth', 'Engineering Precision Journalism', '© 2023–2026 Restoring Democracy\'s Promise. All rights reserved.']) {
      assert.ok(footer.includes(line), line);
    }
  },

  'content is visible without JavaScript, with a skip link to the main landmark'() {
    assert.equal(team.querySelectorAll('.reveal, .hero-enter, .hero-rise, .hero-section').length, 0);
    const skip = team.querySelector('body > a.skip-link');
    assert.equal(skip.getAttribute('href'), '#main-content');
    assert.equal(team.querySelectorAll('main#main-content').length, 1);
  },

  'same-page fragment links resolve, and Standards points at the homepage'() {
    for (const a of team.querySelectorAll('a[href^="#"]')) {
      const id = a.getAttribute('href').slice(1);
      assert.ok(id && team.getElementById(id), `#${id} must exist on the Team page`);
    }
    assert.equal(team.querySelectorAll('a[href="#standards"]').length, 0);
    assert.ok(team.querySelectorAll('a[href="/#standards"]').length >= 3);
    assert.ok(home.getElementById('standards'), 'the homepage still has the section the link targets');
  },

  'the whole wordmark is one home link, with no shutter button'() {
    const { document, link } = load();
    assert.equal(document.querySelectorAll('nav a[href="/"]').length, 1);
    assert.ok(link.classList.contains('site-brand'));
    const img = link.querySelector('img');
    assert.equal(img.getAttribute('alt'), HOME_NAME, 'the link takes its name from the image');
    assert.equal(link.querySelectorAll('img').length, 1);
    assert.equal(link.hasAttribute('aria-label'), false);
    assert.equal(document.getElementById('main-logo'), null, 'no shutter control on this page');
    assert.equal(link.parentElement.querySelectorAll(':scope > button:not(#mobile-toggle)').length, 0);
    assert.equal(link.querySelectorAll('button').length, 0);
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
    assert.doesNotMatch(teamJs, /vault|main-logo/);
    assert.doesNotMatch(teamHtml, /vault\.html|id="main-logo"/);
    assert.match(read('assets', 'js', 'pages', 'home.js'), /vault\.html/, 'the homepage keeps it');
  },

  'the hamburger opens and closes the mobile menu'() {
    const t = load();
    const toggle = t.document.getElementById('mobile-toggle');
    const menu = t.document.getElementById('mobile-menu');
    assert.equal(toggle.getAttribute('aria-controls'), 'mobile-menu');
    assert.ok(!menu.classList.contains('open'));
    t.click(toggle);
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    t.click(toggle);
    assert.ok(!menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    t.click(toggle);
    t.click(menu.querySelector('a'));
    assert.ok(!menu.classList.contains('open'), 'choosing a destination closes the menu');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  },

  'the header has two share controls and the page one status region'() {
    const controls = team.querySelectorAll('[data-action="shareThisPage"]');
    assert.equal(controls.length, 2);
    for (const el of controls) {
      assert.equal(el.tagName, 'BUTTON');
      assert.ok(el.closest('nav.nav-bar'));
      assert.ok((el.getAttribute('aria-label') || el.textContent).trim());
    }
    const status = team.querySelectorAll('#share-status');
    assert.equal(status.length, 1);
    assert.equal(status[0].getAttribute('role'), 'status');
    assert.equal(status[0].getAttribute('aria-live'), 'polite');
    assert.equal(status[0].textContent, '', 'empty until there is something to say');
    assert.equal(team.querySelectorAll('#back-to-top').length, 1, 'one back-to-top control');
  },

  async 'share uses the native share sheet, with the Team page title, text and URL'() {
    const shared = [];
    const t = load({ share: async data => { shared.push({ ...data }); } });
    assert.equal(typeof t.context.shareThisPage, 'function', 'team-v4.js defines the action as a global');
    await t.context.shareThisPage();
    assert.deepEqual(shared, [{
      title: PAGE_TITLE,
      text: "The editorial team of Restoring Democracy's Promise",
      url: PAGE_URL,
    }]);
    assert.equal(t.status(), 'Shared successfully.');
    t.pause();
    assert.equal(t.status(), '', 'the message clears itself');
    assert.doesNotMatch(teamJs, /About\b|\/about\//, 'nothing About-specific was carried into the Team script');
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

  async 'share reports when neither route works'() {
    for (const clipboard of [undefined, async () => { throw new Error('denied'); }]) {
      const t = load({ clipboard });
      await t.context.shareThisPage();
      assert.equal(t.status(), 'Unable to share right now. You can copy the URL from your browser bar.');
    }
  },

  'the page loads only the versioned script, never the legacy path'() {
    assert.equal(team.querySelectorAll(`script[src="${PAGE_SCRIPT}"]`).length, 1);
    for (const old of [V2_SCRIPT, LEGACY_SCRIPT]) {
      assert.equal(team.querySelectorAll(`script[src="${old}"]`).length, 0);
      assert.ok(!teamHtml.includes(`${old}"`), `no reference to ${old} anywhere in the page`);
    }
    assert.doesNotMatch(PAGE_SCRIPT, /\?/, 'versioned by filename: no reliance on query strings reaching the cache key');
  },

  'the earlier scripts are still served, unchanged, at their old paths'() {
    const sha = code => crypto.createHash('sha256').update(code).digest('hex');
    assert.equal(sha(v2Js), V2_SHA256,
      `${V2_SCRIPT} is frozen for cached copies of the two-control Team page; put new behaviour in a new versioned file`);
    assert.equal(sha(legacyJs), LEGACY_SHA256,
      `${LEGACY_SCRIPT} is frozen for cached copies of the Team page before that; put new behaviour in a new versioned file`);
    assert.notEqual(v2Js, teamJs);
    assert.notEqual(legacyJs, teamJs);
  },

  'why the path changed again: the two-control script cannot run a header without a shutter'() {
    // team-v2.js binds the shortcut to #main-logo, which this page no longer
    // has. Had the page kept that path, a cached copy would stop with an
    // error there; under its own path the page never meets it.
    assert.throws(() => load({ code: v2Js }), { name: 'TypeError' });
    assert.match(v2Js, /getElementById\('main-logo'\)\.addEventListener/);
  },

  async 'a cached copy of the two-control Team page still works with the script it loads'() {
    const copied = [];
    const t = load({ page: TWO_CONTROL_PAGE, code: v2Js, clipboard: async url => { copied.push(url); } });
    const toggle = t.document.getElementById('mobile-toggle');
    t.click(toggle);
    assert.ok(t.document.getElementById('mobile-menu').classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(t.click(t.link.querySelector('img')), false, 'its lettering link still navigates');
    await t.context.shareThisPage();
    assert.deepEqual(copied, [PAGE_URL]);
    assert.equal(t.status(), 'Link copied to clipboard.');
  },

  'why the paths differ: the legacy script cannot run the header'() {
    // Had the page kept the oldest path, a cached copy of the legacy script
    // would run against it: the menu works, but the share controls find no
    // shareThisPage() to call and the back-to-top button never appears.
    const t = load({ code: legacyJs });
    assert.equal(typeof t.context.shareThisPage, 'undefined');
    assert.doesNotMatch(legacyJs, /back-to-top|main-logo|share/);
  },

  'a cached copy of the previous Team page still works with the script it loads'() {
    const t = load({ page: PREVIOUS_PAGE, code: legacyJs });
    const toggle = t.document.getElementById('mobile-toggle');
    const menu = t.document.getElementById('mobile-menu');
    t.click(toggle);
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    t.click(menu.querySelector('a'));
    assert.ok(!menu.classList.contains('open'));
    // There the logo and the RDP text sit inside the home link, and the
    // script has no handler on them.
    assert.equal(t.click(t.link.querySelector('img')), false);
    assert.equal(t.click(t.link.querySelector('span')), false);
    assert.equal(t.location.href, PAGE_URL);
  },

  'the page loads the counter once and neither script reports anything to it'() {
    const tags = [...teamHtml.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]);
    const counters = tags.filter(tag => /goatcounter|gc\.zgo\.at/i.test(tag));
    assert.equal(counters.length, 1);
    assert.match(counters[0], /data-goatcounter="https:\/\/restoring-democracy\.goatcounter\.com\/count"/);
    assert.doesNotMatch(teamJs, /goatcounter/i, 'no tracking was added to the Team page script');
    assert.doesNotMatch(v2Js, /goatcounter/i);
    assert.doesNotMatch(legacyJs, /goatcounter/i);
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
