// Write the shared publication footer into the eleven primary pages and the
// exhibits listed after them in PAGES.
//
// The footer has one source: src/site-footer/footer.tmpl (markup) and
// src/site-footer/footer.css (rules). Each page carries two generated regions:
//
//   <!-- site-footer-style:start … -->  in <head>: a <style> with the rules
//   <!-- site-footer-style:end -->
//   <!-- site-footer:start … -->        in <body>: the <footer> markup
//   <!-- site-footer:end -->
//
// Everything between a pair of markers is replaced on every run. The only
// per-page difference is aria-current="page" on the footer link whose href is
// the page's own path. The output is plain HTML in the document itself: no
// client-side include, request or script is involved.
//
//   npm run build:footer            rewrite the regions
//   npm run build:footer -- --check exit 1 if any page is out of date (CI)
//
// Every page is read and validated before any is written: if one page has a
// missing, duplicated or misordered marker, or a <footer> outside its region,
// nothing is changed.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TEMPLATE_HTML = path.join(ROOT, 'src', 'site-footer', 'footer.tmpl');
const TEMPLATE_CSS = path.join(ROOT, 'src', 'site-footer', 'footer.css');

// Public path -> file. The order is the order pages are reported in.
const PAGES = [
  ['/', 'index.html'],
  ['/about/', 'about/index.html'],
  ['/team/', 'team/index.html'],
  ['/analytics/', 'analytics/index.html'],
  ['/journalism/', 'journalism/index.html'],
  ['/corrections/', 'corrections/index.html'],
  ['/ai-use/', 'ai-use/index.html'],
  ['/privacy-policy/', 'privacy-policy/index.html'],
  ['/security-policy/', 'security-policy/index.html'],
  ['/secure-tips/', 'secure-tips/index.html'],
  ['/contribute/', 'contribute/index.html'],
  // Exhibits that carry the standard header and footer.
  ['/iowa-doge-pension-privatize/', 'iowa-doge-pension-privatize/index.html'],
];

const REGIONS = [
  { name: 'site-footer-style', source: 'src/site-footer/footer.css' },
  { name: 'site-footer', source: 'src/site-footer/footer.tmpl' },
];
const startMarker = r => `<!-- ${r.name}:start — generated from ${r.source} by scripts/build_footer.js; do not edit by hand -->`;
const endMarker = r => `<!-- ${r.name}:end -->`;

function readTemplates() {
  const html = fs.readFileSync(TEMPLATE_HTML, 'utf8').replace(/\r\n/g, '\n').trim();
  const css = fs.readFileSync(TEMPLATE_CSS, 'utf8').replace(/\r\n/g, '\n').trim();
  if ((html.match(/<footer\b/g) || []).length !== 1) throw new Error(`${TEMPLATE_HTML} must contain exactly one <footer>`);
  if (/<\/?(script|iframe|style)\b/i.test(html)) throw new Error(`${TEMPLATE_HTML} must not contain script, iframe or style elements`);
  if (/<\/style/i.test(css)) throw new Error(`${TEMPLATE_CSS} must not close the style element`);
  return { html, css };
}

// The footer markup for one page: the template with aria-current="page" on
// every link whose href is exactly the page's path (no fragment).
function renderFooter(pagePath, templates = readTemplates()) {
  let current = 0;
  const html = templates.html.replace(/<a href="([^"]*)"/g, (match, href) => {
    if (href !== pagePath) return match;
    current++;
    return `<a href="${href}" aria-current="page"`;
  });
  if (pagePath !== '/' && current === 0) throw new Error(`The footer has no link to ${pagePath}`);
  return html;
}

// The rules without their comments (they stay in the source file) and
// without blank lines.
function renderStyle(templates = readTemplates()) {
  const css = templates.css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(line => line.trimEnd()).filter(Boolean).join('\n');
  return `<style>\n${css}\n</style>`;
}

const indent = (text, pad) => text.split('\n').map(line => (line ? pad + line : line)).join('\n');
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Locate one region; throws with a precise message if the markers are wrong.
function findRegion(html, region, file) {
  const startRe = new RegExp(`^([ \\t]*)<!-- ${escapeRe(region.name)}:start\\b[^\\n]*-->[ \\t]*$`, 'gm');
  const endRe = new RegExp(`^[ \\t]*<!-- ${escapeRe(region.name)}:end -->[ \\t]*$`, 'gm');
  const starts = [...html.matchAll(startRe)];
  const ends = [...html.matchAll(endRe)];
  if (starts.length !== 1) throw new Error(`${file}: expected one ${region.name}:start marker, found ${starts.length}`);
  if (ends.length !== 1) throw new Error(`${file}: expected one ${region.name}:end marker, found ${ends.length}`);
  const start = starts[0], end = ends[0];
  if (end.index < start.index) throw new Error(`${file}: ${region.name}:end comes before ${region.name}:start`);
  return { from: start.index, to: end.index + end[0].length, pad: start[1] };
}

// The page with both regions regenerated. Pure: no file access.
function applyFooter(html, pagePath, file = pagePath, templates = readTemplates()) {
  const style = findRegion(html, REGIONS[0], file);
  const body = findRegion(html, REGIONS[1], file);
  const headEnd = html.search(/<\/head>/i);
  const bodyStart = html.search(/<body\b/i);
  if (headEnd === -1 || bodyStart === -1) throw new Error(`${file}: missing <head> or <body>`);
  if (!(style.to < headEnd)) throw new Error(`${file}: the site-footer-style region must be inside <head>`);
  if (!(body.from > bodyStart)) throw new Error(`${file}: the site-footer region must be inside <body>`);
  // No footer may live outside the generated region.
  const outside = html.slice(0, body.from) + html.slice(body.to);
  if (/<footer\b/i.test(outside)) throw new Error(`${file}: a <footer> exists outside the site-footer region`);

  const block = (region, content, pad) => [pad + startMarker(region), indent(content, pad), pad + endMarker(region)].join('\n');
  const newStyle = block(REGIONS[0], renderStyle(templates), style.pad);
  const newBody = block(REGIONS[1], renderFooter(pagePath, templates), body.pad);
  return html.slice(0, style.from) + newStyle + html.slice(style.to, body.from) + newBody + html.slice(body.to);
}

function run({ check = false, root = ROOT, pages = PAGES, log = console.log } = {}) {
  const templates = readTemplates();
  // Prepare every page first; write only if all of them are valid.
  const prepared = pages.map(([pagePath, file]) => {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) throw new Error(`${file}: page not found`);
    const before = fs.readFileSync(full, 'utf8');
    return { file, full, before, after: applyFooter(before, pagePath, file, templates) };
  });
  const stale = prepared.filter(p => p.before !== p.after);
  if (check) {
    for (const p of stale) log(`Stale footer: ${p.file}`);
    return stale.length === 0;
  }
  for (const p of stale) { fs.writeFileSync(p.full, p.after); log(`Updated footer: ${p.file}`); }
  if (!stale.length) log('Footers are up to date.');
  return true;
}

module.exports = { PAGES, REGIONS, startMarker, endMarker, readTemplates, renderFooter, renderStyle, applyFooter, run };

if (require.main === module) {
  try {
    const ok = run({ check: process.argv.includes('--check') });
    if (!ok) { console.error('Run `npm run build:footer` and commit the result.'); process.exitCode = 1; }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
