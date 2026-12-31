# Restoring Democracy’s Promise

**Restoring Democracy’s Promise (RDP)** is an independent digital investigative
publication based in Iowa, founded in 2023. This repository contains the source
for its website, [restoring-democracy.org](https://restoring-democracy.org/).

- **Website:** [restoring-democracy.org](https://restoring-democracy.org/)
- **Investigations archive:** [investigations.restoring-democracy.org/archive](https://investigations.restoring-democracy.org/archive)
- **Key Investigations:** [restoring-democracy.org/journalism/](https://restoring-democracy.org/journalism/)
- **RDP Analytics:** [restoring-democracy.org/analytics/](https://restoring-democracy.org/analytics/)
- **Editorial standards:** [restoring-democracy.org/#standards](https://restoring-democracy.org/#standards)
- **Corrections & Updates:** [restoring-democracy.org/corrections/](https://restoring-democracy.org/corrections/)
- **Secure Tips:** [restoring-democracy.org/secure-tips/](https://restoring-democracy.org/secure-tips/)

## About the Publication

RDP examines surveillance, immigration, education, elections, public finance,
government accountability, and the institutions shaping democratic life.

Its reporting emphasizes primary records, documented evidence, transparent
methods, and public accountability. Investigations are built from statutes,
contracts, court filings, procurement documents, audits, and public-records
requests, and they say what the records show and what they do not.

RDP publishes its reporting in two places:

- **The investigations publication**, at
  [investigations.restoring-democracy.org](https://investigations.restoring-democracy.org/),
  carries RDP’s articles, newsletters, and subscriptions. It is hosted on
  Substack and is not part of this repository.
- **The main website**, at [restoring-democracy.org](https://restoring-democracy.org/),
  is the publication’s home. It carries the latest reporting, interactive
  exhibits and evidence pages, RDP Analytics, the editorial team, and the
  publication’s policies. This repository is that website.

More about the publication is on the [About](https://restoring-democracy.org/about/)
and [Editorial Team](https://restoring-democracy.org/team/) pages. Journalists,
researchers, educators, students and technical professionals who want to
propose work can read [Contribute & Collaborate](https://restoring-democracy.org/contribute/).

## Investigative Coverage

The [Key Investigations](https://restoring-democracy.org/journalism/) page
collects RDP’s major bodies of reporting and the exhibits that support them.
They include:

- **The God Machine:** model legislation, dark-money networks, faith-based
  credentialing, and the placement of religious chaplains in public schools
  ([investigation](https://restoring-democracy.org/the-god-machine/),
  [evidence](https://restoring-democracy.org/credentialing-gap/)).
- **The Pincer Movement:** the ideological, financial, and organizational
  architecture behind coordinated pressure on democratic institutions
  ([network map](https://restoring-democracy.org/pincer-dataviz/),
  [financial exhibit](https://restoring-democracy.org/pincer-financial/)).
- **The Cross and the Capitol:** a multipart series on the pipeline connecting
  churches, advocacy networks, model legislation, and state political power
  ([series hub](https://restoring-democracy.org/cross-and-capitol/)).
- **SAVE and identity infrastructure:** how an immigration-status verification
  system expanded into licensing, voter screening, and cross-agency
  identity checks ([investigation](https://restoring-democracy.org/save_america_act/),
  [Iowa case study](https://restoring-democracy.org/save_iowa/),
  [The Standing Query](https://restoring-democracy.org/infographics/standing-query/)).
- **Surveillance and license-plate readers:** public records, contracts,
  policies, and data flows behind Iowa’s automated license-plate reader
  networks ([exhibit](https://restoring-democracy.org/alpr-trap/),
  [bill analysis](https://restoring-democracy.org/iowa-alpr-reform/)).
- **IPERS and public finance:** pension governance, conflicts of interest,
  private-market fees, and proposals to redirect public retirement assets
  ([interactive investigation](https://restoring-democracy.org/iowa-doge-pension-privatize/),
  [court-filing exhibit](https://restoring-democracy.org/ipers-wiggins/)).
- **RAGA and state power:** out-of-state money in attorney general races
  ([money trail](https://restoring-democracy.org/infographics/bird-raga-money-trail/)).

All published articles are listed in the
[investigations archive](https://investigations.restoring-democracy.org/archive).

## RDP Analytics

[RDP Analytics](https://restoring-democracy.org/analytics/) is the research and
methods division of Restoring Democracy’s Promise. It develops data models,
network maps, and statistical analyses that support RDP’s investigative
reporting, examine public records, and test competing explanations against the
documentary record. Its published work includes the
[oversight vacuum analysis](https://restoring-democracy.org/shutdown-analysis/),
the [shutdown accountability model](https://restoring-democracy.org/shutdown-accountability/),
and the Pincer network and financial exhibits. The division also welcomes
collaboration inquiries from journalists, researchers, and public-interest
organizations.

## Website and Publication Structure

The website is a set of static pages served at stable directory routes
(for example, `/about/`). The eleven primary pages are:

| Page | Route | Purpose |
| --- | --- | --- |
| Homepage | [`/`](https://restoring-democracy.org/) | Latest reporting, Signature Investigations, standards, and subscription |
| About | [`/about/`](https://restoring-democracy.org/about/) | Mission, editorial standards, and contact |
| Editorial Team | [`/team/`](https://restoring-democracy.org/team/) | Editorial leadership and coverage areas |
| Contribute & Collaborate | [`/contribute/`](https://restoring-democracy.org/contribute/) | How outside contributors can propose work; linked from the footer, not the primary navigation |
| RDP Analytics | [`/analytics/`](https://restoring-democracy.org/analytics/) | Research and methods division |
| Key Investigations | [`/journalism/`](https://restoring-democracy.org/journalism/) | Directory of major investigations, series, and exhibits |
| Corrections & Updates | [`/corrections/`](https://restoring-democracy.org/corrections/) | Corrections policy and log |
| AI Use & Editorial Principles | [`/ai-use/`](https://restoring-democracy.org/ai-use/) | Statement of Principles on Artificial Intelligence |
| Privacy Policy | [`/privacy-policy/`](https://restoring-democracy.org/privacy-policy/) | Data collection and source data minimization |
| Security Policy | [`/security-policy/`](https://restoring-democracy.org/security-policy/) | Security and vulnerability disclosure |
| Secure Tips | [`/secure-tips/`](https://restoring-democracy.org/secure-tips/) | Confidential contact options for sources |

Interactive exhibits, evidence pages, and dossiers live in their own
directories at the repository root (for example, `alpr-trap/` and
`pincer-dataviz/`) and under `infographics/`. Some exhibits have their own
maintenance notes: [`README_STANDING_QUERY.md`](README_STANDING_QUERY.md) and
[`README_IPERS_BONUS_EXHIBIT.md`](README_IPERS_BONUS_EXHIBIT.md). The
installable web app is documented in [`README_PWA.md`](README_PWA.md).

## Editorial Standards and Policies

RDP’s standards are summarized in the homepage’s
[Standards](https://restoring-democracy.org/#standards) section and on the
[About](https://restoring-democracy.org/about/) page. They include:

- primary documents whenever possible;
- a clear separation between evidence, analysis, and opinion;
- transparent sourcing and methods;
- dated, public corrections rather than silent edits;
- independence from political parties, candidates, and government agencies;
- accessible explanations of complex systems; and
- protection of confidential sources and vulnerable communities.

The governing policies are published on the website:

- [Corrections & Updates](https://restoring-democracy.org/corrections/), including
  [how to report an error](https://restoring-democracy.org/corrections/#how-to-report)
- [AI Use & Editorial Principles](https://restoring-democracy.org/ai-use/)
- [Privacy Policy](https://restoring-democracy.org/privacy-policy/)
- [Security & Vulnerability Disclosure Policy](https://restoring-democracy.org/security-policy/)
- [Secure Tips](https://restoring-democracy.org/secure-tips/)

## Technical Architecture

- **Pages:** hand-written static HTML with vanilla JavaScript. There is no
  front-end framework and no server-side runtime.
- **Styling:** Tailwind CSS compiled into `assets/css/styles.css`, plus
  page-specific rules in each page’s inline `<style>` block. Fonts (Inter, Lora,
  and JetBrains Mono) are self-hosted in `assets/fonts/`.
- **Generated content:** small Node and Python scripts write generated regions
  (the latest-investigations lists, the shared footer, and the Markdown
  companions) directly into committed files. The eleven primary pages deliver
  their core editorial content and navigation links in static HTML, including
  the pre-rendered feeds and the footer, so that content is readable and
  crawlable without JavaScript. On small screens, the header menu opens with
  JavaScript, although its links are present in the initial HTML. Some
  interactive exhibits, charts, calculators, and visualizations require
  JavaScript for their full functionality.
- **Hosting:** Netlify, deployed continuously from this repository. Response
  headers live in [`_headers`](_headers) and redirects in [`_redirects`](_redirects).
- **Edge:** Cloudflare provides DNS, TLS, caching, and related edge services.
- **Content Security Policy:** the site-wide policy in `_headers` omits
  `'unsafe-inline'` from `script-src`, so inline executable scripts and inline
  event handlers are blocked. First-party JavaScript is maintained in external
  `.js` files under `assets/js/` (and, for some exhibits, alongside the page);
  former inline handlers use `data-action` attributes handled by
  `assets/js/actions.js`. JSON-LD blocks are data and stay inline. The policy
  also permits a small set of approved third-party script hosts: GoatCounter’s
  counter (`gc.zgo.at`) on ordinary public pages, and visualization libraries
  used by some exhibits from `cdn.jsdelivr.net` (Chart.js and vis-network).
  One exhibit uses a self-hosted copy of Chart.js in `assets/vendor/`.
  The policy also allows `static.cloudflareinsights.com`, which no page in
  this repository loads directly.
  `npm run test:csp` fails if inline JavaScript or handlers return.
- **Readership analytics:** GoatCounter on ordinary public pages. Sensitive
  pages are excluded (see below).
- **Search and discovery:** canonical URLs on every indexable page,
  [`sitemap.xml`](sitemap.xml), [`robots.txt`](robots.txt), JSON-LD structured
  data, and Markdown companions for nine primary pages.

<details>
<summary><strong>Versioned scripts and mixed caches</strong></summary>

Browsers and the CDN cache page HTML and scripts separately, for hours at a
time, so a visitor can receive a page from one deploy and a script from
another. A script that does not recognize the markup on the page can break it.
For that reason:

- Page scripts are versioned by filename, not query string, so versioning does
  not depend on how a cache keys query strings. When a page’s markup changes
  in a way an older script cannot handle, the page loads a new file (for
  example, `about-v5.js` after `about-v4.js`), and the earlier files stay in
  place, byte for byte. The page tests pin their hashes.
- Once a deploy is more than a cache lifetime old, the scripts of pages older
  than the previous one can be deleted together with their pins in the test.
- Page-specific styling lives in each page’s inline `<style>` block rather than
  in new utilities in `assets/css/styles.css`, so a cached stylesheet from an
  earlier deploy still styles the page correctly.

Current page scripts and their frozen predecessors:

| Page | Current script | Frozen earlier scripts | Pinned by |
| --- | --- | --- | --- |
| Homepage feed | `assets/js/latest-feed-v2.js` | `assets/js/latest-feed.js` | `npm run test:feed` |
| About | `assets/js/pages/about-v4.js` | `about-v3.js`, `about-v2.js`, `about.js` | `npm run test:about` |
| Team | `assets/js/pages/team-v4.js` | `team-v3.js`, `team-v2.js`, `team.js` | `npm run test:team` |
| Contribute & Collaborate | `assets/js/pages/contribute.js` | none | `npm run test:contribute` |
| RDP Analytics | `assets/js/pages/analytics-v3.js` | `analytics-v2.js`, `analytics.js` | `npm run test:analytics` |
| Key Investigations | `assets/js/pages/journalism-v2.js` | `journalism.js`, `journalism-2.js` | `npm run test:journalism` |
| Secure Tips | `assets/js/pages/secure-tips-v3.js` | `secure-tips-v2.js`, `secure-tips.js` | `npm run test:tips` |
| Privacy Policy | `assets/js/pages/privacy-policy-v3.js` | `privacy-policy-v2.js`, `privacy-policy.js` | `npm run test:privacy` |
| Corrections | `assets/js/pages/corrections-v3.js` | `corrections-v2.js`, `corrections.js` | `npm run test:corrections` |
| AI Use | `assets/js/pages/ai-use-v3.js` | `ai-use-v2.js`, `ai-use.js` | `npm run test:ai-use` |
| Security Policy | `assets/js/pages/security-policy-v3.js` | `security-policy-v2.js`, `security-policy.js` | `npm run test:security` |
| Pension exhibit | `assets/js/pages/iowa-doge-pension-privatize-v2.js` | `iowa-doge-pension-privatize.js` | `npm run test:pension` |

`assets/js/latest-feed.js` is the previous homepage row renderer. It can be
deleted once no cached copy of the pre-December-2026 homepage can still be
served. A future feed markup change that an older renderer cannot read gets a
new file (`latest-feed-v3.js`). `latest-investigations.json` is shared by every
version, so only add fields to it; do not rename or remove fields an older
renderer reads.

</details>

<details>
<summary><strong>Sensitive pages and analytics exclusions</strong></summary>

Secure Tips, the Security Policy and Contribute & Collaborate are
deliberately free of readership analytics and third-party requests. All three:

- are on the exclusion list in `scripts/audit_analytics.py`;
- load only same-origin files;
- set `<meta name="referrer" content="no-referrer">`; and
- keep their email addresses inside `<!--email_off-->` comments, so
  Cloudflare’s email obfuscation, if enabled at the edge, leaves them readable
  without JavaScript.

Contribute & Collaborate takes proposals by email only (a `mailto:` link to
the press address with the subject “Contribution Proposal”); it has no form
and sends confidential sources to Secure Tips. `npm run test:contribute` fails
if analytics, a form, a third-party resource or an additional address appears
on it, or if its wording begins to promise compensation, employment,
publication, internships or partnerships. When its guidance changes, update
the visible “Last updated” date and `dateModified` together.

Secure Tips has no form and no Markdown companion. Its script makes no network
request and stores nothing; its copy buttons write to the clipboard only when
pressed, and its share control passes on the canonical address only.
`npm run test:tips` fails if analytics, a third-party resource, a form, or a
changed contact identifier appears on the page. When the guidance changes,
update the visible “Last updated” date and `dateModified` together.

The Security Policy’s two Safe Harbor paragraphs are pinned word for word by
`npm run test:security`. [`/.well-known/security.txt`](.well-known/security.txt)
is maintained separately.

Other routes excluded from analytics are listed, with reasons, in
`scripts/audit_analytics.py`. Add a newly created sensitive or non-content
route there before publishing it.

</details>

## Development and Maintenance

The repository contains no deploy-time build configuration: every file the
website serves, including the compiled stylesheet and the generated regions,
is committed. Node.js 22 and Python 3.12 (the versions CI uses) run the generators and
tests. Install the development dependencies once:

```sh
npm ci
```

| Task | Command |
| --- | --- |
| Rebuild the compiled stylesheet | `npm run build:css` (or `npm run watch:css` while editing) |
| Regenerate all Markdown companions | `npm run build:markdown` |
| Regenerate the shared footer | `npm run build:footer` |
| Re-render the feed blocks from the committed JSON | `python scripts/build_latest_investigations.py --render-only`, then `npm run build:markdown -- --feed` |

After editing a page, regenerate whatever depends on it, run the relevant
tests (see [Testing and Validation](#testing-and-validation)), and commit the
source and generated files together.

<details>
<summary><strong>Primary page notes</strong></summary>

- **Header:** the primary pages share the homepage’s header row. The
  homepage’s header controls belong to the homepage only; on every other page
  the header logo is a plain link to `/` wherever it is tapped.
  `npm run test:home` enforces this.
- **Team:** `npm run test:team` fails if the Team page’s header drifts from the
  homepage’s or its shared reading rules drift from the About page’s.
- **RDP Analytics:** the header shows the RDP Analytics wordmark
  (`assets/rdp-analytics-wordmark-gold-header-*.{webp,png}`, cropped from
  `assets/rdp-analytics-logo-1200.png` and drawn at 160×56, or 140×49 from
  1024px to 1279px) inside the shared header row. To return to the
  publication’s wordmark, replace the header link and the two
  `.analytics-wordmark` rules with the Team page’s link and `.site-wordmark`
  rules.
- **Privacy Policy:** a single long-form reading column with an always-visible
  table of contents and 16 numbered sections under their original anchor ids.
  As an ordinary public page, it keeps GoatCounter. When the policy changes,
  update the visible “Last Updated” date.
- **Corrections & Updates:** ten sections under their original anchor ids. The
  masthead shows the policy’s revision date; the corrections log keeps its own
  “Log updated” date, which changes only when a verified correction is added.
  `npm run test:corrections` pins each existing log entry’s text and links, so
  a new correction also means adding an entry to the test’s `LOG` list.
- **AI Use & Editorial Principles:** twelve sections under their original
  anchor ids. When the policy changes, update the visible version and “Last
  Updated” date together with `version` and `dateModified` in the page’s
  structured data; `npm run test:ai-use` checks that they agree.
- **Security Policy:** effective and updated dates appear in the masthead and
  in the page’s structured data.

</details>

<details>
<summary><strong>Back-to-top control</strong></summary>

The floating back-to-top control on Key Investigations, About, Team, RDP
Analytics, Secure Tips, the Privacy Policy, Corrections, AI Use, and the
Security Policy works the same way everywhere:

- It is `inert` in the HTML and whenever it is hidden (below the 600px scroll
  threshold), so it is never a tab stop while hidden.
- It starts correctly on a page that opens already scrolled. The first check
  runs on `load`; reading `scrollY` earlier forces layout before first paint
  and measurably delays desktop LCP.
- Activating it moves keyboard focus to the page’s H1 (`id="page-title"`,
  `tabindex="-1"`, with a keyboard-only focus ring) using `preventScroll`,
  then scrolls up: smoothly, or immediately for readers who ask for reduced
  motion. In that case, the page’s inline CSS also turns off smooth scrolling
  and the control’s transitions.

`npm run test:back-to-top` checks the eight administrative pages against Key
Investigations’ implementation.

</details>

### Publication footer

The eleven primary pages, and the exhibits listed after them in `PAGES` in
`scripts/build_footer.js`, share one footer. Its only sources are
`src/site-footer/footer.tmpl` (markup) and `src/site-footer/footer.css`
(rules). `scripts/build_footer.js` writes both into each page as ordinary HTML,
between generated markers:

```html
<!-- site-footer-style:start … -->   in <head>: a <style> with the footer rules
<!-- site-footer-style:end -->
<!-- site-footer:start … -->         in <body>: the <footer> itself
<!-- site-footer:end -->
```

The footer is therefore complete in the initial HTML, crawlable, and usable
without JavaScript. Nothing is fetched or assembled in the browser, and its
wordmark reuses the header’s image files, so it adds no request. The only
difference between pages is `aria-current="page"` on the footer link whose
`href` is the page’s own path (the homepage has none). The press address sits
inside `<!--email_off-->`. The footer rules use their own `site-footer-*`
classes and do not depend on utilities in `assets/css/styles.css` (apart from
`.sr-only`), for the mixed-cache reason described above.

To change the footer:

1. Edit `src/site-footer/footer.tmpl` or `src/site-footer/footer.css`. Never
   edit the copies between the markers; the next build overwrites them.
2. Run `npm run build:footer`. It validates every footer page first (exactly one
   start and end marker for each region, in order, the style region inside
   `<head>`, and no `<footer>` outside its region) and writes nothing if any
   page fails. Running it again changes nothing.
3. Run `npm run build:markdown` (the homepage companion carries the footer’s
   Contact column) and `npm run test:footer`, then commit the template, the
   pages, and the Markdown together.

`npm run build:footer -- --check` exits non-zero if any page is out of date.
To add a page, give it the two pairs of markers, add it to `PAGES` in
`scripts/build_footer.js`, and add its scripts to `SCRIPTS` (and the page
count) in `scripts/test_footer.js`. The footer must already link to the page:
the generator marks that link `aria-current="page"` and refuses a page it
does not link to. The feed importer and
the Markdown generator touch only their own regions, so they can run in any
order with the footer build.

The footer’s “Featured Exhibits” row (The Dream Machine, Pension
Privatization, The God Machine, Pincer Movement, and Financial Superhighway)
keeps the internal links those exhibit pages had in the earlier per-page
footers. Removing the row is a one-block edit to the template, followed by the
steps above.

<details>
<summary><strong>Exhibits with the standard header and footer</strong></summary>

The Iowa pension exhibit (`/iowa-doge-pension-privatize/`) carries the Team
page’s header, control for control, and the shared footer. The exhibit keeps
its own light palette, sections, and charts. Under the header, a sticky
exhibit bar holds its section links (plain anchors, so they work without
JavaScript) and the link to the original investigation. A closing “Source
Investigation” section above the footer links to the original article and to
Key Investigations. `npm run test:pension` fails if the header drifts from the
Team page’s or any of those links goes missing.

To bring another exhibit over, follow the same pattern: copy the Team page’s
`<nav class="nav-bar">`, its spacer, and its `.site-wordmark` and `.home-nav`
rules; give the page a skip link and `<main id="main-content">`; move the
exhibit’s own navigation into a bar under the header; keep a link back to the
original reporting; load the page’s behavior from a new versioned script;
and add the page to the footer build as described above.

</details>

### Markdown companions

The homepage, About, Corrections, RDP Analytics, Team, Contribute &
Collaborate, AI Use, Key Investigations, and Security Policy pages have
generated Markdown companions at `/index.md`, `/about/index.md`,
`/corrections/index.md`, `/analytics/index.md`, `/team/index.md`,
`/contribute/index.md`, `/ai-use/index.md`, `/journalism/index.md`, and
`/security-policy/index.md`. They are derived from the public HTML, carry
canonical links back to the HTML pages, and are advertised through
`rel="alternate"` links; `_headers` serves them as `text/markdown` with an
HTML canonical. The homepage and Key Investigations companions include the
pre-rendered latest investigations, and the scheduled feed workflow
regenerates both whenever the feed changes. Substack articles are not covered.

After editing one of these pages, run `npm run build:markdown` and commit the
updated `.md` file. `npm run test:markdown` checks for drift.

### Sitemap

[`sitemap.xml`](sitemap.xml) lists the indexable HTML pages on
`https://restoring-democracy.org`, and `robots.txt` points to it. Each entry:

- uses the canonical HTTPS hostname and the trailing-slash directory route;
- matches its page’s `<link rel="canonical">` exactly; and
- points to a page that is not `noindex` and is not a redirect.

The sitemap deliberately leaves out redirect utilities (`go/`), `noindex`
pages, orphaned or duplicate artifacts, Markdown companions, feed JSON,
scripts and other assets, internal documentation, and articles hosted on the
investigations subdomain. Entries carry no `priority` or `changefreq`.

`<lastmod>` is optional. Add or update it, in `YYYY-MM-DD` form, only when a
page’s content, structured data, or navigation changes substantively, using
the date the change reached `main`; formatting-only and copyright-year edits
do not count. The feed importer does not edit `sitemap.xml`, so the dates for
`/` and `/journalism/` reflect the last change to those pages’ own content,
not the most recent feed refresh.

When you add, move, or retire a page, update `sitemap.xml` and run
`npm run test:sitemap`. The audit checks both directions: every sitemap URL
against its local page, and every local page that claims a canonical URL on the
production origin against the sitemap. Intentional exclusions are listed, with
their classifications, in `EXPECTED_EXCLUSIONS` in `scripts/audit_sitemap.py`.

## Automated Publishing and Feed Updates

`.github/workflows/latest-investigations.yml` runs every three hours (and can be
started manually from the Actions tab). It:

1. tests the importer;
2. fetches the investigations RSS feed and writes the 11 newest posts to
   `latest-investigations.json`;
3. renders the five newest into the homepage’s `#latest-feed` block in
   `index.html` and the six newest into Key Investigations’ `#journalism-feed`
   list in `journalism/index.html`;
4. regenerates both pages’ Markdown companions; and
5. commits the feed, HTML, and Markdown together if anything changed. Netlify
   redeploys on the commit.

The homepage shows the newest post as the lead story (section label, full
headline, date, and summary) and the next four as a compact list of dated
headlines. Publishing a new article therefore changes the lead with no manual
homepage edit. The lead is text-only by design: the feed’s images live on
Substack’s CDN, and the homepage makes no third-party image requests.

<details>
<summary><strong>Feed importer details</strong></summary>

The RSS feed supplies titles, links, dates, and each post’s subtitle (stored as
a plain-text `summary`); it does not include the assigned Substack section. The
importer resolves each published post’s `section_id` through the public
`/api/v1/posts/<slug>` response and matches it to the publication homepage’s
public section-name data. Subcategories keep their own names, such as “Voting
Rights & Election Systems”. A post with no subtitle or section renders without
those lines.

The importer refreshes section assignments even when RSS content is
unchanged. It never substitutes a post tag or the generic “Investigation”
label for a section; unassigned or unresolvable sections stay blank. A lookup
failure preserves the last verified label for the same article while allowing
RSS updates to continue; if the lookup succeeds with a different section ID,
the old label is not reused. The JSON itself holds the small last-good section
cache, so no separate cache file or credentials are needed. No post bodies,
tags, images, or subscriber data are persisted.

Substack’s public post endpoint and homepage preload format are unsupported
interfaces and can change. Warnings in the Actions log identify failures, and
the next scheduled run retries. A feed fetch or XML parse failure keeps the
entire last-good JSON file.

</details>

<details>
<summary><strong>Pre-rendered blocks and feed revisions</strong></summary>

The homepage block sits between the `latest-feed:start` and `latest-feed:end`
markers in `index.html`, and the Key Investigations list between the
`journalism-feed:start` and `journalism-feed:end` markers in
`journalism/index.html`. Both blocks are prepared before either file is
written, so a missing marker in one page changes neither; if markers are
missing, the importer fails without changing any file. Do not edit the
generated blocks by hand.

The lead and list are part of the initial HTML: they do not shift the page as
it loads, and they are readable without JavaScript. In the browser,
`/assets/js/latest-feed-v2.js` (homepage) and
`/assets/js/pages/journalism-v2.js` (Key Investigations) refresh the rows from
`/latest-investigations.json` only when that file is newer than the cached
HTML. “Newer” is decided by a feed revision: the UTC time the importer
generated the feed (for example, `2026-11-14T03:00:00Z`), stored as
`"revision"` in the JSON and as `data-feed-revision` on `#latest-feed` and
`#journalism-feed`. It changes only when the items change and never moves
backward. An older, equal, missing, or malformed revision never replaces the
rows on the page, so a stale cached JSON file cannot undo a newer page.

To re-render the blocks from the committed JSON without network access:

```sh
python scripts/build_latest_investigations.py --render-only
npm run build:markdown -- --feed   # both pages; --home rebuilds the homepage alone
```

</details>

## Testing and Validation

Pull requests run these workflows when the files they cover change:

| Workflow | What it runs |
| --- | --- |
| `latest-feed-check.yml` | Feed importer unit tests and the page tests (`test:feed`, `test:home`, `test:about`, `test:team`, `test:contribute`, `test:analytics`, `test:tips`, `test:privacy`, `test:corrections`, `test:ai-use`, `test:security`, `test:journalism`, `test:back-to-top`, `test:pension`) |
| `footer-check.yml` | `npm run build:footer -- --check` and `npm run test:footer` |
| `markdown-check.yml` | `npm run test:markdown` |
| `csp-check.yml` | `scripts/audit_csp.py`, its unit tests, and `npm run test:actions` |
| `pwa-check.yml` | `scripts/audit_pwa.py` and its unit tests |

Netlify also reports its own deploy checks on each pull request.

<details>
<summary><strong>All test commands</strong></summary>

```sh
python -m unittest discover -s scripts -p 'test_latest_investigations.py'  # feed importer
npm run test:feed         # pre-rendered homepage block matches latest-feed-v2.js; legacy renderer intact
npm run test:home         # homepage header; homepage-only header controls on no other page
npm run test:about        # About: header matches the homepage, one home-link wordmark, share controls, versioned scripts
npm run test:team         # Team: header matches the homepage, shared rules match About, approved wording, versioned scripts
npm run test:contribute   # Contribute & Collaborate: shared header and rules, eight sections, editorial guardrails, mailto, no analytics
npm run test:analytics    # RDP Analytics: division wordmark, approved wording, exhibits, menu keyboard behavior, versioned scripts
npm run test:tips         # Secure Tips: approved guidance and identifiers, copy controls, no analytics or third-party requests
npm run test:privacy      # Privacy Policy: 16 sections and anchors, approved wording, GoatCounter kept, versioned scripts
npm run test:corrections  # Corrections: ten sections, approved wording, corrections log unchanged, versioned scripts
npm run test:ai-use       # AI Use: twelve sections, version and dates, permitted and prohibited uses, versioned scripts
npm run test:security     # Security Policy: seven sections, Safe Harbor unchanged, no analytics, no-referrer, email fences
npm run test:journalism   # Key Investigations: sections and entries, structured data, pre-rendered feed and revision rule
npm run test:back-to-top  # back-to-top control on the nine administrative pages
npm run test:pension      # pension exhibit: standard header and footer, links to the original investigation, charts and slider
npm run test:footer       # shared footer: generated and current, approved links, aria-current, generator safety
npm run build:footer -- --check
npm run test:markdown     # Markdown companions match their HTML
npm run test:csp          # no inline JavaScript or handlers; CSP audit unit tests
npm run test:actions      # data-action dispatcher (assets/js/actions.js)
npm run test:sitemap      # sitemap against local pages, in both directions
npm run test:pwa          # installable web app manifest and icons
python -m unittest discover -s scripts -p 'test_pwa.py'
node scripts/test_ipers_incentive_engine.js   # IPERS bonus calculator engine
python3 scripts/verify_asset_refs.py          # local asset references in top-level HTML files
```

`npm run test:sitemap`, the IPERS engine test, and the asset-reference check
are not run by CI; run them locally when you change the files they cover. The
Standing Query exhibit’s browser test is described in
[`README_STANDING_QUERY.md`](README_STANDING_QUERY.md); it needs a person at
the keyboard and is not suited to unattended runs.

</details>

<details>
<summary><strong>Analytics placement audit</strong></summary>

`scripts/audit_analytics.py` checks that every eligible public page carries
exactly one GoatCounter snippet and that excluded pages carry none. It scans
every `.html` file under the repository root, including `node_modules/` when
that directory exists, so run it against a clean export of the published
files:

```sh
dir=$(mktemp -d) && git archive HEAD | tar -x -C "$dir" && python3 "$dir/scripts/audit_analytics.py"
```

[`ANALYTICS_TRACKING_AUDIT.md`](ANALYTICS_TRACKING_AUDIT.md) records the
original migration from Google Analytics to GoatCounter.

</details>

## Security and Vulnerability Reporting

The authoritative policy is the
[Security & Vulnerability Disclosure Policy](https://restoring-democracy.org/security-policy/)
on the website, including its
[Safe Harbor](https://restoring-democracy.org/security-policy/#safe-harbor)
terms. [`SECURITY.md`](SECURITY.md) is a short reporting guide, and
[`security.txt`](https://restoring-democracy.org/.well-known/security.txt) is
the machine-readable list of contacts.

Report vulnerabilities privately, as those documents describe. Do not post
vulnerabilities or sensitive details in a public GitHub issue, pull request,
or discussion. For documents or confidential information related to an
investigation, use [Secure Tips](https://restoring-democracy.org/secure-tips/)
instead.

## Contact

- **Press and general inquiries:**
  [press@restoring-democracy.org](mailto:press@restoring-democracy.org)
- **Report an error:**
  [Corrections & Updates](https://restoring-democracy.org/corrections/#how-to-report)
- **Contribution and collaboration proposals:** see
  [Contribute & Collaborate](https://restoring-democracy.org/contribute/)
- **Confidential tips:**
  [Secure Tips](https://restoring-democracy.org/secure-tips/), which explains
  each contact option and its risks
- **Security vulnerabilities:** see
  [Security and Vulnerability Reporting](#security-and-vulnerability-reporting)

## License

Unless otherwise noted, the website code in this repository is licensed under the MIT License. See the `LICENSE` file for details.

Editorial content, reporting, graphics, logos, brand materials, and published investigative work are © Restoring Democracy’s Promise and may not be reused without permission unless separately licensed or quoted under applicable fair-use principles.

## Copyright

© 2023–2026 Restoring Democracy’s Promise. All rights reserved.
