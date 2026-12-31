// Regression tests for the shared publication footer on the eleven primary pages
// and the exhibits that carry it (see PAGES in scripts/build_footer.js).
//
// The footer has one source, src/site-footer/footer.tmpl and footer.css, and
// scripts/build_footer.js writes it into each page between generated markers.
// These tests check:
//   1. Every page carries exactly one generated style region in <head> and one
//      footer region in <body>, and both are what the generator writes now
//      (no hand edits, no drift).
//   2. The footer's content and link order are the approved ones, identical on
//      every footer page; the only difference is aria-current="page" on the
//      page's own link (none on the homepage).
//   3. Contact: the press address with a working mailto inside Cloudflare's
//      email_off fence, the corrections reporting anchor (which exists), and
//      Secure Tips. No webmaster address, general telephone number or retired
//      tagline anywhere in a footer.
//   4. Source protection: Secure Tips, Security Policy and Contribute &
//      Collaborate stay free of analytics, the footer loads nothing new (no
//      script, iframe, form or third-party resource; its wordmark is the
//      header's own files) and works without JavaScript. The footer pages
//      name no address outside the published set.
//   5. The generator is idempotent, refuses missing, duplicate or misordered
//      markers and stray footers, and writes nothing if any page is invalid.
//   6. It works alongside the feed importer and the Markdown generator: a
//      re-rendered feed leaves the footer current, and the homepage's
//      Markdown companion keeps the press contact and Secure Tips.
//   7. Each page's header navigation and scripts are unchanged by the
//      footer, and every featured exhibit and internal destination exists.
//
// Nothing here makes a network request.
//
// Run: npm run test:footer
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseHTML } = require('linkedom');
const footer = require('./build_footer.js');

const root = path.resolve(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const text = node => node.textContent.replace(/\s+/g, ' ').trim();

const PRESS = 'press@restoring-democracy.org';
const PAGES = footer.PAGES.map(([pagePath, file]) => {
  const html = read(file);
  return { pagePath, file, html, document: parseHTML(html).document };
});

// The approved footer, in order: [href, visible text].
const APPROVED = [
  ['/journalism/', 'Key Investigations'],
  ['/analytics/', 'RDP Analytics'],
  ['https://investigations.restoring-democracy.org/archive', 'Browse All Investigations ↗'],
  ['https://investigations.restoring-democracy.org/subscribe', 'Subscribe'],
  ['https://investigations.restoring-democracy.org/feed', 'RSS Feed'],
  ['/about/', 'About RDP'],
  ['/team/', 'Editorial Team'],
  ['/contribute/', 'Contribute & Collaborate'],
  ['/#standards', 'Editorial Standards'],
  ['/ai-use/', 'AI Use & Editorial Principles'],
  ['/corrections/', 'Corrections & Updates'],
  ['/privacy-policy/', 'Privacy Policy'],
  ['/security-policy/', 'Security Policy'],
  [`mailto:${PRESS}`, PRESS],
  ['/corrections/#how-to-report', 'Report an Error'],
  ['/secure-tips/', 'Secure Tips →'],
  // Retained for internal discoverability (see README, "Publication footer").
  ['/dream_machine/', 'The Dream Machine'],
  ['/iowa-doge-pension-privatize/', 'Pension Privatization'],
  ['/the-god-machine/', 'The God Machine'],
  ['/pincer-dataviz/', 'Pincer Movement'],
  ['/pincer-financial/', 'Financial Superhighway'],
];
const HEADINGS = ['Site information', 'Investigations', 'Publication', 'Contact', 'Featured Exhibits'];
const RETIRED = ['Quantifying the Truth', 'Engineering Precision Journalism', 'Evidence-driven', 'Document-first', 'webmaster', 'Webmaster'];
// The footer pages publish only these addresses (Secure Tips' dedicated tip
// address appears on Secure Tips and in the Privacy Policy).
const PUBLISHED_ADDRESSES = new Set([
  PRESS, 'compliance@restoring-democracy.org', 'security@restoring-democracy.org',
  'restoringdemocracyspromise.scoop255@passmail.net',
]);
// Each page's scripts, as they were before the footer change (the pension
// exhibit's are its own new generation, pinned by scripts/test_pension_exhibit.js).
const GC = 'https://gc.zgo.at/count.js';
const page = name => ['/assets/js/actions.js', `/assets/js/pages/${name}`];
const SCRIPTS = {
  '/': ['/assets/js/actions.js', '/assets/js/pages/home.js', '/assets/js/latest-feed-v2.js', GC],
  '/about/': [...page('about-v4.js'), GC],
  '/team/': [...page('team-v4.js'), GC],
  '/analytics/': [...page('analytics-v3.js'), GC],
  '/journalism/': [...page('journalism-v2.js'), GC],
  '/corrections/': [...page('corrections-v3.js'), GC],
  '/ai-use/': [...page('ai-use-v3.js'), GC],
  '/privacy-policy/': [...page('privacy-policy-v3.js'), GC],
  '/security-policy/': page('security-policy-v3.js'),
  '/secure-tips/': page('secure-tips-v3.js'),
  '/contribute/': page('contribute.js'),
  '/iowa-doge-pension-privatize/': ['/assets/vendor/chartjs/chart.umd.min.js', ...page('iowa-doge-pension-privatize-v2.js'), GC],
};
const NO_ANALYTICS = ['/secure-tips/', '/security-policy/', '/contribute/'];

const footerLinks = doc => [...doc.querySelector('footer').querySelectorAll('a')].map(a => [a.getAttribute('href'), text(a)]);

function tempSite(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rdp-footer-'));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
  return dir;
}

const tests = {
  'every page has one generated style region and one footer region, both current'() {
    for (const { pagePath, file, html } of PAGES) {
      for (const region of footer.REGIONS) {
        assert.equal(html.split(footer.startMarker(region)).length - 1, 1, `${file}: ${region.name}:start`);
        assert.equal(html.split(footer.endMarker(region)).length - 1, 1, `${file}: ${region.name}:end`);
      }
      const head = html.slice(0, html.indexOf('</head>'));
      assert.ok(head.includes(footer.startMarker(footer.REGIONS[0])), `${file}: footer rules are in <head>`);
      assert.equal((html.match(/<footer\b/g) || []).length, 1, `${file}: one footer`);
      assert.equal(footer.applyFooter(html, pagePath, file), html, `${file} is out of date: run npm run build:footer`);
    }
    assert.equal(footer.run({ check: true, log: () => {} }), true);
  },

  'the content and link order are the approved ones on every footer page'() {
    assert.equal(PAGES.length, 12);
    for (const { file, document } of PAGES) {
      const el = document.querySelector('footer');
      assert.equal(el.getAttribute('role'), 'contentinfo', file);
      assert.deepEqual(footerLinks(document), APPROVED, file);
      assert.deepEqual([...el.querySelectorAll('h2, h3')].map(text), HEADINGS, file);
      const identity = el.querySelector('.site-footer-identity');
      assert.deepEqual([...identity.querySelectorAll('p')].map(text), ['Independent digital investigative publication', 'Based in Iowa · Founded 2023'], file);
      assert.equal(text(el.querySelector('.site-footer-bottom p').firstChild), '© 2023–2026 Restoring Democracy’s Promise. All rights reserved.', file);
      const tip = el.querySelector('.site-footer-receipts-tip');
      assert.equal(text(tip), 'This project is powered by receipts.', file);
      assert.equal(tip.getAttribute('aria-hidden'), 'true', 'the decorative receipts note is hidden from assistive technology');
      // Arrows are decoration: link names stay plain words.
      for (const span of el.querySelectorAll('a span')) assert.equal(span.getAttribute('aria-hidden'), 'true', file);
    }
  },

  'the markup is identical on every page apart from aria-current on the page\'s own link'() {
    const strip = html => html.replace(/ aria-current="page"/g, '');
    const reference = strip(footer.renderFooter('/'));
    for (const { pagePath, file, document } of PAGES) {
      const el = document.querySelector('footer');
      const current = [...el.querySelectorAll('[aria-current]')];
      if (pagePath === '/') {
        assert.equal(current.length, 0, 'the homepage has no footer link of its own');
      } else {
        assert.equal(current.length, 1, file);
        assert.equal(current[0].getAttribute('href'), pagePath, file);
        assert.equal(current[0].getAttribute('aria-current'), 'page', file);
      }
      assert.equal(strip(footer.renderFooter(pagePath)), reference, file);
    }
    // A fragment on another page is never marked current.
    assert.ok(!footer.renderFooter('/corrections/').includes('href="/corrections/#how-to-report" aria-current'));
  },

  'contact: the press address works, inside the email_off fence, and the reporting anchor exists'() {
    for (const { file, html, document } of PAGES) {
      const el = document.querySelector('footer');
      const mail = [...el.querySelectorAll('a[href^="mailto:"]')];
      assert.equal(mail.length, 1, file);
      assert.equal(mail[0].getAttribute('href'), `mailto:${PRESS}`);
      assert.equal(text(mail[0]), PRESS);
      assert.equal(text(mail[0].parentNode.querySelector('.site-footer-press-label')), 'Press and General Inquiries');
      const region = html.slice(html.indexOf(footer.startMarker(footer.REGIONS[1])), html.indexOf(footer.endMarker(footer.REGIONS[1])));
      assert.match(region, new RegExp(`<!--email_off--><a href="mailto:${PRESS}"[^>]*>${PRESS}</a><!--/email_off-->`), `${file}: readable without JavaScript under Cloudflare email protection`);
      assert.equal(el.querySelector('a.site-footer-tips').getAttribute('href'), '/secure-tips/');
    }
    const corrections = parseHTML(read('corrections', 'index.html')).document;
    assert.ok(corrections.getElementById('how-to-report'), '/corrections/#how-to-report has a target');
    assert.match(text(corrections.getElementById('how-to-report')), /How to Report an Error/);
    assert.ok(parseHTML(read('index.html')).document.getElementById('standards'), '/#standards has a target');
  },

  'no webmaster address, general telephone number or retired tagline in any footer'() {
    for (const { file, document } of PAGES) {
      const el = document.querySelector('footer');
      const all = el.outerHTML;
      for (const word of RETIRED) assert.ok(!all.includes(word), `${file}: "${word}"`);
      assert.doesNotMatch(all, /tel:|754|293-?6975|Signal/i, file);
      assert.doesNotMatch(all, /Banner_RDP_Gen3_Gold_Aperture/, `${file}: the retired footer image`);
    }
  },

  'the general telephone number is gone from every public file'() {
    const hits = [];
    const walk = dir => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.git', '_shots'].includes(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(html?|md|json|txt|xml|js|mjs|webmanifest|vcf)$/i.test(entry.name) && !full.startsWith(__dirname)) {
          if (/754[\s.)-]*293[\s.-]*6975|7542936975/.test(fs.readFileSync(full, 'utf8'))) hits.push(path.relative(root, full));
        }
      }
    };
    walk(root);
    assert.deepEqual(hits, []);
  },

  'source protection: analytics stay off the sensitive pages and the footer loads nothing new'() {
    for (const { pagePath, file, html, document } of PAGES) {
      const el = document.querySelector('footer');
      assert.equal(el.querySelectorAll('script, iframe, form, input, object, embed, link, style').length, 0, file);
      assert.doesNotMatch(el.outerHTML, /\son[a-z]+=/i, `${file}: no inline handlers`);
      for (const a of el.querySelectorAll('a')) {
        assert.ok(!a.hasAttribute('target'), `${file}: footer links open in the same tab`);
        const href = a.getAttribute('href');
        assert.ok(/^(\/|mailto:|https:\/\/investigations\.restoring-democracy\.org\/)/.test(href), `${file}: ${href}`);
      }
      // The footer's only image is the header wordmark: same files, same
      // srcset and sizes, so the browser reuses the header's download.
      const imgs = [...el.querySelectorAll('img')];
      assert.equal(imgs.length, 1, file);
      assert.equal(imgs[0].getAttribute('loading'), 'lazy');
      assert.equal(imgs[0].getAttribute('alt'), 'Restoring Democracy’s Promise');
      const footSource = el.querySelector('source');
      const header = document.querySelector('nav.nav-bar');
      const headSource = [...header.querySelectorAll('source')].find(s => /rdp-wordmark-gold-header/.test(s.getAttribute('srcset')));
      if (pagePath === '/analytics/') {
        assert.equal(headSource, undefined, 'RDP Analytics keeps its own header wordmark');
      } else {
        assert.ok(headSource, `${file}: header wordmark`);
        assert.equal(footSource.getAttribute('srcset'), headSource.getAttribute('srcset'), file);
        assert.equal(footSource.getAttribute('sizes'), headSource.getAttribute('sizes'), file);
        assert.equal(imgs[0].getAttribute('src'), header.querySelector('img[src*="rdp-wordmark-gold-header"]').getAttribute('src'), file);
      }
      for (const src of [imgs[0].getAttribute('src'), ...footSource.getAttribute('srcset').split(',').map(s => s.trim().split(/\s+/)[0])]) {
        assert.ok(src.startsWith('/assets/') && fs.existsSync(path.join(root, src)), `${file}: ${src}`);
      }
      const counters = [...html.matchAll(/<script\b[^>]*>/gi)].filter(m => /goatcounter|gc\.zgo\.at/i.test(m[0]));
      assert.equal(counters.length, NO_ANALYTICS.includes(pagePath) ? 0 : 1, `${file}: GoatCounter`);
    }
    for (const pagePath of NO_ANALYTICS) {
      const { html, document } = PAGES.find(p => p.pagePath === pagePath);
      assert.equal(document.querySelector('meta[name="referrer"]').getAttribute('content'), 'no-referrer', pagePath);
      assert.doesNotMatch(html, /goatcounter|gc\.zgo\.at|googletagmanager|google-analytics/i, pagePath);
      for (const el of document.querySelectorAll('script[src], link[href], img[src], source[srcset], iframe[src]')) {
        const url = el.getAttribute('src') || el.getAttribute('href') || el.getAttribute('srcset');
        if (el.tagName === 'LINK' && /^(canonical|alternate)$/i.test(el.getAttribute('rel') || '')) continue;
        assert.ok(!/^(https?:)?\/\//i.test(url) || /^https:\/\/restoring-democracy\.org\//.test(url), `${pagePath}: third-party resource ${url}`);
      }
    }
  },

  'the footer pages publish only the approved addresses, and only press is general'() {
    for (const { file, html } of PAGES) {
      const found = new Set(html.replace(/<wbr>/g, '').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []);
      for (const address of found) assert.ok(PUBLISHED_ADDRESSES.has(address.toLowerCase()), `${file}: unexpected address ${address}`);
      assert.ok(found.has(PRESS), file);
    }
    // Security reports and formal requests keep their own channels.
    assert.match(read('security-policy', 'index.html'), /mailto:security@restoring-democracy\.org/);
    assert.match(read('corrections', 'index.html'), /mailto:compliance@restoring-democracy\.org/);
    assert.match(read('privacy-policy', 'index.html'), /mailto:compliance@restoring-democracy\.org/);
    assert.match(read('.well-known', 'security.txt'), /security@restoring-democracy\.org/);
  },

  'the footer works without JavaScript: every destination is a plain link in the HTML'() {
    for (const { file, document } of PAGES) {
      const el = document.querySelector('footer');
      for (const a of el.querySelectorAll('a')) {
        assert.ok(a.getAttribute('href') && !/^(#|javascript:)/i.test(a.getAttribute('href')), file);
        assert.ok(!a.hasAttribute('data-action'), file);
      }
      assert.ok(!el.hasAttribute('hidden') && !el.hasAttribute('inert'), file);
    }
  },

  'every internal footer destination exists, including the featured exhibits'() {
    for (const [href] of APPROVED.filter(([h]) => h.startsWith('/'))) {
      const file = path.join(root, href.split('#')[0], 'index.html');
      assert.ok(fs.existsSync(file), href);
    }
  },

  'each page\'s header navigation and scripts are as before'() {
    for (const { pagePath, file, document } of PAGES) {
      assert.ok(document.querySelector('nav.nav-bar'), `${file}: header`);
      assert.ok(document.querySelector('a.skip-link[href="#main-content"]') || pagePath === '/', `${file}: skip link`);
      const scripts = [...document.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
      assert.deepEqual(scripts, SCRIPTS[pagePath], file);
      assert.equal(document.querySelectorAll('footer script').length, 0, file);
    }
  },

  'generator: idempotent, and the same output for the same input'() {
    for (const { pagePath, file, html } of PAGES) {
      const once = footer.applyFooter(html, pagePath, file);
      assert.equal(footer.applyFooter(once, pagePath, file), once, file);
    }
    assert.equal(footer.renderStyle(), footer.renderStyle());
    assert.ok(footer.renderStyle().startsWith('<style>\n') && footer.renderStyle().endsWith('\n</style>'));
  },

  'generator: refuses missing, duplicate and misordered markers and stray footers'() {
    const { html } = PAGES[1];
    const [style, body] = footer.REGIONS;
    const cases = {
      'missing start': html.replace(footer.startMarker(body), ''),
      'missing end': html.replace(footer.endMarker(body), ''),
      'missing style start': html.replace(footer.startMarker(style), ''),
      'duplicate start': html.replace(footer.startMarker(body), `${footer.startMarker(body)}\n  ${footer.startMarker(body)}`),
      'duplicate end': html.replace(footer.endMarker(style), `${footer.endMarker(style)}\n  ${footer.endMarker(style)}`),
      'end before start': html.replace(footer.startMarker(body), 'START').replace(footer.endMarker(body), footer.startMarker(body)).replace('START', footer.endMarker(body)),
      'stray footer': html.replace('<main', '<footer>old</footer>\n<main'),
      'style region in body': html.replace(/[ \t]*<!-- site-footer-style:start[\s\S]*?site-footer-style:end -->\n/, '').replace('<main', `${footer.startMarker(style)}\n${footer.endMarker(style)}\n<main`),
    };
    for (const [name, broken] of Object.entries(cases)) {
      assert.notEqual(broken, html, `${name}: the case changes the page`);
      assert.throws(() => footer.applyFooter(broken, '/about/', 'about/index.html'), Error, name);
    }
  },

  'generator: writes nothing when any page is invalid, and writes every stale page otherwise'() {
    const files = Object.fromEntries(footer.PAGES.map(([, file]) => [file, read(file)]));
    const stale = html => html.replace('Independent digital investigative publication', 'Old text');
    files['index.html'] = stale(files['index.html']);
    files['secure-tips/index.html'] = files['secure-tips/index.html'].replace(footer.endMarker(footer.REGIONS[1]), '');
    const dir = tempSite(files);
    assert.throws(() => footer.run({ root: dir, log: () => {} }), /site-footer:end/);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), files['index.html'], 'nothing was written');
    // Repair the broken page: now the stale page is reported, then rewritten.
    fs.writeFileSync(path.join(dir, 'secure-tips/index.html'), read('secure-tips', 'index.html'));
    const logged = [];
    assert.equal(footer.run({ root: dir, check: true, log: m => logged.push(m) }), false);
    assert.deepEqual(logged, ['Stale footer: index.html']);
    footer.run({ root: dir, log: () => {} });
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), read('index.html'));
    assert.equal(footer.run({ root: dir, check: true, log: () => {} }), true);
    fs.rmSync(dir, { recursive: true, force: true });
  },

  'compatibility: the feed importer re-renders its blocks without disturbing the footer'() {
    const python = ['python3', 'python'].find(cmd => { try { execFileSync(cmd, ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } });
    assert.ok(python, 'Python is needed for the feed importer');
    const files = {
      'scripts/build_latest_investigations.py': read('scripts', 'build_latest_investigations.py'),
      'latest-investigations.json': read('latest-investigations.json'),
      'index.html': read('index.html'),
      'journalism/index.html': read('journalism', 'index.html'),
    };
    // Empty the generated feed blocks so the importer has something to do.
    files['index.html'] = files['index.html'].replace(/(<!-- latest-feed:start[^\n]*-->\n)[\s\S]*?([ \t]*<!-- latest-feed:end -->)/, '$1$2');
    files['journalism/index.html'] = files['journalism/index.html'].replace(/(<!-- journalism-feed:start[^\n]*-->\n)[\s\S]*?([ \t]*<!-- journalism-feed:end -->)/, '$1$2');
    const dir = tempSite(files);
    execFileSync(python, [path.join(dir, 'scripts', 'build_latest_investigations.py'), '--render-only'], { cwd: dir, stdio: 'pipe' });
    for (const file of ['index.html', 'journalism/index.html']) {
      const after = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.equal(after, read(file), `${file}: the importer restores the committed page, footer included`);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  },

  'compatibility: the Markdown companions are current and keep the homepage contact'() {
    execFileSync(process.execPath, [path.join(__dirname, 'build_markdown.js'), '--check'], { stdio: 'pipe' });
    const home = read('index.md');
    assert.match(home, /## Contact\n\nPress and General Inquiries: \[press@restoring-democracy\.org\]\(mailto:press@restoring-democracy\.org\)/);
    assert.match(home, /\[Report an Error\]\(https:\/\/restoring-democracy\.org\/corrections\/#how-to-report\)/);
    assert.match(home, /\[Secure Tips\]\(https:\/\/restoring-democracy\.org\/secure-tips\/\)/);
    assert.match(home, /## Have a confidential tip\?/);
    for (const md of ['index.md', 'about/index.md', 'corrections/index.md', 'analytics/index.md', 'team/index.md', 'ai-use/index.md', 'journalism/index.md', 'security-policy/index.md', 'contribute/index.md']) {
      const body = read(md);
      assert.doesNotMatch(body, /webmaster@|tel:|Quantifying the Truth|Engineering Precision|Featured Exhibits|Site information/, md);
    }
  },

  'the homepage keeps #contact as a concise Secure Tips callout above the footer'() {
    const doc = PAGES[0].document;
    const section = doc.getElementById('contact');
    assert.ok(section, '#contact still resolves');
    assert.equal(text(section.querySelector('h2')), 'Have a confidential tip?');
    assert.equal(text(section.querySelector('p')), 'For sensitive information or documents, use our Secure Tips page. It explains how to contact us and the risks associated with each method. No contact method is risk-free.');
    assert.deepEqual([...section.querySelectorAll('a')].map(a => [a.getAttribute('href'), text(a)]), [['/secure-tips/', 'Visit Secure Tips →']]);
    assert.doesNotMatch(section.outerHTML, /mailto:|tel:/);
    const main = doc.querySelector('main');
    assert.equal(main.lastElementChild, section, 'the callout closes the page body, immediately above the footer');
    for (const id of ['standards']) assert.ok(doc.getElementById(id), id);
  },

  'structured data: the organization lists the press address and no telephone'() {
    for (const file of ['index.html', 'about/index.html']) {
      const doc = parseHTML(read(file)).document;
      const nodes = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)).flatMap(d => d['@graph'] || [d]);
      const org = nodes.find(n => n['@id'] === 'https://restoring-democracy.org/#organization');
      assert.equal(org.email, PRESS, file);
      assert.ok(!('telephone' in org), file);
      assert.equal(org.founder['@id'], 'https://restoring-democracy.org/team/#timothy-c-tucker', file);
      assert.deepEqual(org.sameAs, ['https://www.linkedin.com/company/restoring-democracy-s-promise/', 'https://muckrack.com/media-outlet/restoring-democracy'], file);
      assert.ok(org.logo && org.foundingDate === '2023', file);
    }
    for (const { file, html } of PAGES) assert.doesNotMatch(html, /"telephone"/, file);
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
