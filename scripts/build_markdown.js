// Generate lightweight Markdown companions from the published HTML source.
// Run `npm run build:markdown` after editing any page in PAGES.
const fs = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const TurndownService = require('turndown');

const root = path.resolve(__dirname, '..');
const site = 'https://restoring-democracy.org';
const pages = ['/', '/about/', '/corrections/', '/analytics/', '/team/', '/contribute/', '/ai-use/', '/journalism/', '/security-policy/'];
const check = process.argv.includes('--check');
// --home: the homepage only. --feed: the pages that show the latest-investigations
// feed (the homepage and Key Investigations), for the scheduled feed workflow.
const homeOnly = process.argv.includes('--home');
const feedOnly = process.argv.includes('--feed');
let stale = false;

for (const pathname of homeOnly ? ['/'] : feedOnly ? ['/', '/journalism/'] : pages) {
  const directory = path.join(root, pathname);
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  const { document } = parseHTML(html);
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || new URL(pathname, site).href;
  const title = document.querySelector('title')?.textContent.trim();
  const description = document.querySelector('meta[name="description"]')?.getAttribute('content');
  if (!title || !description) throw new Error(`Missing page metadata: ${pathname}`);

  // Retain the published editorial body and links, omitting site chrome and
  // scripts that cannot be represented usefully in a text document.
  const body = document.body;
  // A keyboard skip link is useful in HTML but not in a linear document.
  if (pathname === '/ai-use/' || pathname === '/team/' || pathname === '/contribute/' || pathname === '/analytics/' || pathname === '/security-policy/' || pathname === '/journalism/' || pathname === '/corrections/') body.querySelector('.skip-link')?.remove();
  if (pathname === '/') {
    // The HTML uses CSS to separate each date from its headline.
    for (const date of body.querySelectorAll('#latest-feed .recent-date')) {
      date.after(document.createTextNode(' — '));
    }
  }
  if (pathname === '/journalism/') {
    // As on the homepage: CSS separates each date from its headline.
    for (const date of body.querySelectorAll('#journalism-feed .desk-date')) {
      date.after(document.createTextNode(' — '));
    }
  }
  if (pathname === '/') {
    // Footer navigation is left out of every companion, but the homepage's
    // general contact details now live only in the shared footer: carry its
    // Contact column (press address, error reports, Secure Tips) over as the
    // homepage companion's closing section.
    const contact = body.querySelector('footer [data-markdown="contact"]');
    if (!contact) throw new Error('The homepage footer has no [data-markdown="contact"] column');
    const section = document.createElement('section');
    const heading = document.createElement('h2');
    heading.textContent = contact.querySelector('h3').textContent.trim();
    section.append(heading);
    for (const item of contact.querySelectorAll('li')) {
      const line = document.createElement('p');
      for (const child of [...item.childNodes]) {
        if (child.nodeType === 1 && child.matches('span:not([aria-hidden])')) {
          line.append(document.createTextNode(`${child.textContent.trim()}: `));
        } else line.append(child.cloneNode(true));
      }
      section.append(line);
    }
    (body.querySelector('main') || body).append(section);
  }
  for (const element of body.querySelectorAll('nav, footer, script, style, svg, button, form, noscript, template')) {
    element.remove();
  }
  for (const element of body.querySelectorAll('[aria-hidden="true"], [hidden]')) element.remove();
  for (const element of body.querySelectorAll('a[href]')) {
    const href = element.getAttribute('href');
    if (href && !/^(mailto:|tel:|javascript:)/i.test(href)) {
      element.setAttribute('href', new URL(href, canonical).href);
    }
  }
  for (const element of body.querySelectorAll('img[src]')) {
    element.setAttribute('src', new URL(element.getAttribute('src'), canonical).href);
  }

  const converter = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced' });
  converter.remove(['iframe', 'input', 'select', 'textarea']);
  const content = converter.turndown(body.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
  const markdown = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    `canonical: ${JSON.stringify(canonical)}`,
    '---',
    '',
    content,
    '',
  ].join('\n');
  const destination = path.join(directory, 'index.md');
  if (check) {
    if (!fs.existsSync(destination) || fs.readFileSync(destination, 'utf8') !== markdown) {
      console.error(`Stale Markdown: ${path.relative(root, destination)}`);
      stale = true;
    }
  } else {
    fs.writeFileSync(destination, markdown);
    console.log(`Generated ${path.relative(root, destination)}`);
  }
}
if (stale) process.exitCode = 1;
