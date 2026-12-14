# Restoring Democracy’s Promise

This repository contains the source code for [restoring-democracy.org](https://restoring-democracy.org/), the official web presence for **Restoring Democracy’s Promise**, an independent investigative journalism and civic accountability project.

Restoring Democracy’s Promise publishes evidence-driven reporting, interactive exhibits, public-records analysis, and systems-level investigations focused on democracy, surveillance, public finance, immigration, education, and the hidden machinery of political power.

## Project Mission

Restoring Democracy’s Promise exists to restore democratic accountability through rigorous, source-forward investigations.

We trace money, map influence, document institutional failure, and explain how power operates across government, private industry, courts, data systems, and political networks. The site serves as the public front door for our reporting, exhibits, source dossiers, and reader engagement.

## Website Structure

The site is a static newsroom and exhibit platform built around clean, durable public routes.

Key components include:

1. **Main Landing Page**
   - Introduces the project, its mission, and current investigative priorities.
   - Directs readers to featured investigations, public exhibits, Substack reporting, and contact channels.

2. **Interactive Investigation Pages**
   - Standalone public exhibits built around specific reporting threads.
   - These pages may include timelines, diagrams, document links, source notes, and explanatory graphics.

3. **Source-Forward Dossiers**
   - Public-facing pages that organize evidence, records, filings, and supporting material behind major investigations.
   - These are designed to make complex systems easier for readers, journalists, policymakers, and watchdogs to inspect.

4. **Reader and Press Contact Infrastructure**
   - Dedicated contact paths for press inquiries, corrections, secure tips, and public feedback.

5. **Substack Integration**
   - Long-form reporting is published through Restoring Democracy’s Promise on Substack, while this site provides durable exhibit pages, landing pages, navigation, and supporting public infrastructure.

## Technology Stack

This is a modern static website built for speed, readability, security, and long-term maintainability.

- **Framework:** None. The site uses clean HTML, CSS, and vanilla JavaScript.
- **Styling:** Custom CSS with responsive layouts and page-specific styling where needed.
- **Interactivity:** Vanilla JavaScript for exhibit behavior, timelines, cards, and lightweight data presentation.
- **Deployment:** Hosted through Netlify and connected to this GitHub repository for continuous deployment.
- **Edge / DNS / Security:** Uses Cloudflare for DNS, caching, TLS, and related edge configuration.
- **Routing:** Public pages use clean directory routes where possible, with redirects maintained for older legacy paths.

## Editorial Standards

### Latest publications feed

`.github/workflows/latest-investigations.yml` refreshes the 11 latest standalone
posts every three hours. The RSS feed supplies titles, links, dates, and each
post's subtitle (stored as a plain-text `summary`); it does not currently
include the assigned Substack section. The importer resolves each
published post's `section_id` through the public `/api/v1/posts/<slug>` response
and matches it to the publication homepage's public section-name data. The
homepage shows the newest post as the lead story (section label, full
headline, date, and summary) and the next four as a compact list of dated
headlines; the lead is never repeated in the list, and older posts stay
reachable through the "Browse all investigations" archive link. Publishing a
new post therefore changes the lead with no manual homepage edit. The lead is
text-only by design: the feed's post images live on Substack's CDN, and the
homepage makes no third-party image requests. A post with no subtitle or
section simply renders without those lines. Subcategories keep their own
names, such as "Voting Rights & Election Systems".

The importer refreshes assignments even when RSS content is unchanged. It
never substitutes a post tag or the generic "Investigation" label for a section.
Unassigned or unresolvable sections stay blank. Lookup failures preserve the
last verified label for the same article while allowing RSS updates to continue;
if the post lookup succeeds with a different section ID, the old label is not
reused. The JSON itself holds the small last-good section cache, so no separate
cache file or credentials are needed. No post bodies, tags, images, or
subscriber data are persisted.

The same run renders the five newest items into the homepage's `#latest-feed` block in
`index.html` (between the `latest-feed:start` / `latest-feed:end` markers) and the
six newest into Key Investigations' `#journalism-feed` list in
`journalism/index.html` (between the `journalism-feed:start` / `journalism-feed:end`
markers), then regenerates both pages' `index.md` companions from that HTML. It
commits the feed, HTML, and Markdown together. Both blocks are prepared before
either file is written, so a missing marker in one page changes neither. The lead and list are part of the initial HTML: they do
not shift the page when the page loads, and they are readable without JavaScript. In the
browser, a small script (`/assets/js/latest-feed-v2.js` on the homepage,
`/assets/js/pages/journalism-v2.js` on Key Investigations) refreshes the rows from
`/latest-investigations.json` only when that file is newer than the cached HTML. "Newer" is decided by a feed
revision (the UTC time the importer generated the feed, e.g.
`2026-11-14T03:00:00Z`) stored as `"revision"` in the JSON and as
`data-feed-revision` on `#latest-feed` and `#journalism-feed`. It changes only when the items change,
never moves backwards, and an older, equal, missing, or malformed revision never
replaces the rows on the page, so a stale cached JSON cannot undo a newer
homepage. Do not edit the generated
block by hand; to re-render it from the committed JSON without network access,
run `python scripts/build_latest_investigations.py --render-only` followed by
`npm run build:markdown -- --feed` (both pages; `--home` still rebuilds the
homepage alone). If the markers are missing, the importer fails without
changing any file.

The browser renderer is a versioned asset. The homepage HTML and its scripts
are cached separately, by browsers and by the CDN, for hours at a time, so a
visitor can receive a page from one deploy and a script from another. A
renderer that does not recognize the markup on the page treats the list as
empty and overwrites it. For that reason:

- `assets/js/latest-feed-v2.js` renders the current markup (lead story plus
  recent list) and is the only feed script `index.html` loads.
- `assets/js/latest-feed.js` is the previous row renderer, kept byte-for-byte
  at its old path so cached copies of the previous homepage keep working. It
  is frozen: `npm run test:feed` pins its hash. It can be deleted once no
  cached copy of the pre-December-2026 homepage can still be served.
- A future markup change that an older renderer cannot read gets a new file
  (`latest-feed-v3.js`), with the current one left in place the same way.
  `latest-investigations.json` is shared by every version, so only add fields
  to it; do not rename or remove the ones an older renderer reads.
- Key Investigations follows the same rule: `assets/js/pages/journalism-v2.js`
  renders its current rows; `assets/js/pages/journalism.js` and
  `assets/js/pages/journalism-2.js` are the previous page's menu and feed
  scripts, kept byte-for-byte (`npm run test:journalism` pins both hashes).

For the same reason, homepage-only styling lives in the `<style>` block in
`index.html` rather than in new utilities in `assets/css/styles.css`: a cached
stylesheet from an earlier deploy still styles the page correctly.

The About page follows the same rule for its page script. `about/index.html`
loads `assets/js/pages/about-v4.js`; `about-v3.js`, `about-v2.js` and `about.js`
are the scripts of the earlier About pages, kept byte-for-byte at their paths and
pinned by `npm run test:about`. Versioning is by filename, not query string,
so it does not depend on how a cache keys query strings. The next incompatible
change gets `about-v5.js`, with `about-v4.js` left in place. Once a deploy is
more than a cache lifetime old, the scripts of pages older than the previous
one can be deleted together with their pins in the test.

The Team page is built the same way. `team/index.html` carries the homepage
header and the About page's reading rules in its own `<style>` block and loads
`assets/js/pages/team-v4.js`; `team-v3.js`, `team-v2.js` and `team.js` are the
earlier Team pages' scripts, kept byte-for-byte at their paths and pinned by
`npm run test:team`. The same test fails if the Team page's header drifts
from the homepage's or its shared rules drift from the About page's.

The RDP Analytics page follows the same pattern, with one branding exception:
its header shows the RDP Analytics wordmark
(`assets/rdp-analytics-wordmark-gold-header-*.{webp,png}`, cropped from
`assets/rdp-analytics-logo-1200.png` to its artwork and drawn at 160x56, or
140x49 from 1024px to 1279px) inside the same header row. `analytics/index.html`
loads `assets/js/pages/analytics-v3.js`; `analytics-v2.js` and `analytics.js` are
the earlier pages' scripts, kept byte-for-byte and pinned by
`npm run test:analytics`. To return to the publication's wordmark, replace the
header link and the two `.analytics-wordmark` rules with the Team page's link
and `.site-wordmark` rules.

The Secure Tips page uses the same header, masthead and reading surface, and is
deliberately free of analytics: it stays on the exclusion list in
`scripts/audit_analytics.py`, loads only same-origin files, has no form, sets
`<meta name="referrer" content="no-referrer">`, and has no Markdown companion.
Its script, `assets/js/pages/secure-tips-v3.js` (the earlier `secure-tips-v2.js` and
`secure-tips.js` stay, frozen), makes no network request and
stores nothing; the Copy Username and Copy Email buttons write to the clipboard
only when pressed, and sharing passes on the canonical address only. Both email
addresses on the page sit inside `<!--email_off-->` comments so that Cloudflare's
email obfuscation, if enabled at the edge, leaves them readable without
JavaScript. `assets/js/pages/secure-tips.js` is the previous page's script, kept
byte-for-byte and pinned by `npm run test:tips`, which also fails if analytics,
a third-party resource, a form or a changed Signal username or tip address
appears on the page. When the guidance changes, update the visible "Last
updated" date and `dateModified` together.

The Privacy Policy uses the same header and masthead and the shared footer, with a single
long-form reading column, an always-visible table of contents and the 16
numbered sections under their original anchor ids. As an ordinary public page
it keeps GoatCounter. Its script is `assets/js/pages/privacy-policy-v3.js`;
`privacy-policy-v2.js` and `privacy-policy.js` are the earlier pages' scripts, kept
byte-for-byte and pinned by `npm run test:privacy`. When the policy changes,
update the visible "Last Updated" date.

Corrections & Updates follows the Privacy Policy's layout, with its ten
sections under their original anchor ids. The masthead shows the policy's own
revision date; the corrections log keeps its separate "Log updated" date,
which changes only when a verified correction is added. `npm run
test:corrections` pins each existing log entry's text and links, so a new
correction means adding an entry to the test's `LOG` list. Its script is
`assets/js/pages/corrections-v3.js`; `corrections-v2.js` and `corrections.js` are
the earlier pages' scripts, kept byte-for-byte.

AI Use & Editorial Principles uses the same layout, with its twelve
sections under their original anchor ids and the policy's version and
dates in the masthead. When the policy changes, update the visible version
and "Last Updated" date together with `version` and `dateModified` in the
page's structured data; `npm run test:ai-use` checks they agree. Its script
is `assets/js/pages/ai-use-v3.js`; `ai-use-v2.js` and `ai-use.js` are the
earlier pages' scripts, kept byte-for-byte.

The Security & Vulnerability Disclosure page uses the same layout, with its
effective and updated dates in the masthead and in the page's structured data.
Like Secure Tips, it is deliberately free of readership analytics: it is on the
exclusion list in `scripts/audit_analytics.py`, sets
`<meta name="referrer" content="no-referrer">`, and keeps its email addresses
inside `<!--email_off-->` comments so they stay readable without JavaScript.
Its two Safe Harbor paragraphs are pinned word for word by
`npm run test:security`. Its script is
`assets/js/pages/security-policy-v3.js`;
`security-policy-v2.js` and `security-policy.js` are the earlier pages' scripts, kept
byte-for-byte. `/.well-known/security.txt` is maintained separately.

The floating back-to-top control on Key Investigations and the eight pages above
works one way everywhere. It is `inert` in the HTML and whenever it is hidden
(the 600px threshold), so it is never a tab stop, and it starts correctly on a page
that opens already scrolled (the first check runs on `load`; reading `scrollY` earlier
forces layout before first paint and measurably delays desktop LCP). Activating it moves keyboard focus to the page's
H1 (`id="page-title"`, `tabindex="-1"`, with a keyboard-only focus ring) using
`preventScroll`, then scrolls up: smoothly, or immediately for readers who
ask for reduced motion, in which case the page's inline CSS also turns off smooth
scrolling and the control's transitions. `npm run test:back-to-top` checks all eight
pages against Key Investigations' implementation.

The five-activation shortcut on the header shutter belongs to the homepage
only (`assets/js/pages/home.js`). On every other page the header logo is a
plain link to `/` wherever it is tapped; `npm run test:home` fails if any
other page loads a script that opens the vault or carries a shutter button.

Substack's public post endpoint and homepage preload format are unsupported
interfaces and can change. Warnings in the Actions log identify failures; the
next scheduled run retries. A feed fetch or XML parse failure keeps the entire
last-good JSON file. Offline regression tests run on PRs and before scheduled
imports:

```sh
python -m unittest discover -s scripts -p 'test_latest_investigations.py'
npm run test:feed   # pre-rendered block matches assets/js/latest-feed-v2.js; legacy renderer intact
npm run test:home   # header mark: shutter button, lettering home link, mocked unlock event; shortcut on no other page
npm run test:about  # About page: header matches the homepage, one home-link wordmark, share controls, versioned script, earlier scripts intact
npm run test:team   # Team page: header matches the homepage, shared rules match About, approved wording, versioned script
npm run test:analytics  # RDP Analytics: division wordmark in the shared header, approved wording, exhibits, menu keyboard behaviour, versioned script
npm run test:tips   # Secure Tips: approved guidance, exact Signal username and tip address, copy controls, no analytics or third-party requests, canonical-only sharing
npm run test:privacy  # Privacy Policy: shared header and footer, 16 sections and anchors, approved wording, GoatCounter kept, versioned script
npm run test:corrections  # Corrections: Privacy Policy header and rules, ten sections, approved wording, corrections log unchanged, versioned script
npm run test:ai-use  # AI Use: Privacy Policy header and rules, twelve sections, version and dates, permitted and prohibited uses, versioned script
npm run test:security  # Security Policy: AI Use header and rules, seven sections, Safe Harbor unchanged, no analytics, no-referrer, email fences, versioned script
npm run test:back-to-top  # back-to-top control on the eight administrative pages: inert while hidden, focus to the H1, reduced motion, versioned scripts
npm run test:journalism  # Key Investigations: AI Use header and rules, five sections and every entry, structured data, pre-rendered feed and revision rule, legacy scripts intact
npm run test:footer  # shared footer on the ten primary pages: generated and current, approved links in order, aria-current, press address, no telephone, generator safety, feed and Markdown compatibility
python scripts/build_latest_investigations.py
```

### Publication footer

The ten primary pages (the homepage, About, Team, RDP Analytics, Key
Investigations, Corrections & Updates, AI Use, Privacy Policy, Security Policy
and Secure Tips) share one footer. Its only source is
`src/site-footer/footer.tmpl` (markup) and `src/site-footer/footer.css`
(rules); `scripts/build_footer.js` writes both into each page as ordinary HTML,
between generated markers:

```html
<!-- site-footer-style:start … -->   in <head>: a <style> with the footer rules
<!-- site-footer-style:end -->
<!-- site-footer:start … -->         in <body>: the <footer> itself
<!-- site-footer:end -->
```

The footer is therefore complete in the initial HTML, crawlable, and works
without JavaScript; nothing is fetched or assembled in the browser, and its
wordmark is the header's own image files, so it adds no request. The only
difference between pages is `aria-current="page"` on the footer link whose
`href` is the page's own path (the homepage has none). The press address sits
inside `<!--email_off-->` so Cloudflare's email obfuscation leaves it readable
without JavaScript. The rules use their own `site-footer-*` classes and do not
depend on utilities in `assets/css/styles.css` (apart from `.sr-only`), for the
same mixed-cache reason as the page scripts above.

To change the footer:

1. Edit `src/site-footer/footer.tmpl` or `src/site-footer/footer.css`. Never
   edit the copies between the markers; the next build overwrites them.
2. Run `npm run build:footer`. It validates all ten pages first (exactly one
   start and end marker for each region, in order, the style region inside
   `<head>`, no `<footer>` outside its region) and writes nothing if any page
   fails. Running it again changes nothing.
3. Run `npm run build:markdown` (the homepage companion carries the footer's
   Contact column) and `npm run test:footer`, then commit the template, the
   pages and the Markdown together.

`npm run build:footer -- --check` exits non-zero if any page is out of date;
`.github/workflows/footer-check.yml` runs it and `npm run test:footer` on pull
requests. To add a page, give it the two pairs of markers and add it to
`PAGES` in `scripts/build_footer.js` and `scripts/test_footer.js`. The feed
importer and the Markdown generator only touch their own regions, so they run
in any order with the footer build.

The "Featured Exhibits" row keeps the footer links the established exhibit
pages already had (The Dream Machine, Pension Privatization, The God Machine,
Pincer Movement, Financial Superhighway), now the same on all ten pages, so
removing the older per-page exhibit lists did not reduce their internal links.
Removing the row is a one-block edit to the template, followed by the steps
above.

### Markdown companions

The homepage, About, Corrections, Analytics, Team, AI Use, Key Investigations, and Security Policy pages have generated
Markdown companions at `/index.md`, `/about/index.md`, `/corrections/index.md`,
`/analytics/index.md`, `/team/index.md`, `/ai-use/index.md`, `/journalism/index.md`, and `/security-policy/index.md`. They are derived from the public HTML source, carry
canonical links back to the HTML pages, and are advertised through
`rel="alternate"` links. The homepage and Key Investigations companions include
the pre-rendered latest investigations; the scheduled feed workflow regenerates
both whenever the feed changes.

After editing one of these HTML files, run `npm run build:markdown` and commit
the updated `.md` file. `npm run test:markdown` checks for drift; the PR workflow
runs that check automatically. This pilot does not cover Substack articles.

Restoring Democracy’s Promise emphasizes:

- primary documents whenever possible;
- clear separation between evidence, analysis, and opinion;
- transparent sourcing;
- careful correction of errors;
- public-interest framing;
- accessible explanations of complex systems;
- protection of sensitive sources and vulnerable communities.

This repository contains website infrastructure. Published reporting, source notes, and exhibits may include editorial content subject to additional copyright protections.

## Contact

For press and general inquiries, email press@restoring-democracy.org. To report an error, see
[https://restoring-democracy.org/corrections/#how-to-report](https://restoring-democracy.org/corrections/#how-to-report).

For sensitive matters, use the secure contact options on [Secure Tips](https://restoring-democracy.org/secure-tips/).

## License

Unless otherwise noted, the website code in this repository is licensed under the MIT License. See the `LICENSE` file for details.

Editorial content, reporting, graphics, logos, brand materials, and published investigative work are © Restoring Democracy’s Promise and may not be reused without permission unless separately licensed or quoted under applicable fair-use principles.

## Copyright

© 2023–2026 Restoring Democracy’s Promise. All rights reserved.
