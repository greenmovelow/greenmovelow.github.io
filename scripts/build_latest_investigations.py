#!/usr/bin/env python3
"""Build latest-investigations.json from the RDP Investigations Desk RSS feed.

Security posture:
- Fetches the fixed public feed, publication homepage, and post metadata URLs.
- Refuses XML containing DOCTYPE/ENTITY declarations (entity-expansion guard).
- Emits sanitized feed fields (title, link, date, and the post's public RSS
  subtitle as a plain-text summary) and the assigned section ID/name only.
- Strips all HTML from RSS fields; collapses whitespace; truncates lengths.
- Allowlists article-link hosts and normalizes legacy Substack links to the
  canonical investigations subdomain; strips query strings and fragments.
- Keeps last-known section metadata on lookup failure; never guesses from tags.
- Writes the output file only when item content actually changed, so the
  scheduled workflow produces no noise commits.
- Renders the newest items into the homepage's #latest-feed block (between the
  latest-feed:start/end markers in index.html): the newest story as the lead
  (headline, date, section and summary) and the next four as a compact list.
  The block is in the initial HTML: no layout shift when it loads, and readable
  without JavaScript. Older stories stay reachable through the archive link
  that sits outside the block. The
  markup mirrors the homepage refresh script; scripts/test_latest_feed_render.js
  checks that the two stay identical.
- Renders the six newest items, the same way, into the Key Investigations
  page's #journalism-feed list (between the journalism-feed:start/end markers
  in journalism/index.html) as a dated list of headlines. That markup mirrors
  /assets/js/pages/journalism-v2.js; scripts/test_journalism_page.js checks it.
  Both pages are prepared before either is written, so a missing marker on
  either page leaves every file untouched.
- Stamps a feed revision (UTC generation time, "YYYY-MM-DDTHH:MM:SSZ") into
  the JSON ("revision"), the homepage (#latest-feed data-feed-revision) and
  the Key Investigations page (#journalism-feed data-feed-revision). It changes only when the items change, always moves
  forward, and reflects build order rather than article dates. The browser
  replaces the pre-rendered rows only with a JSON whose revision is newer, so
  a stale cached JSON can never overwrite newer HTML.

Run from the repository root:  python scripts/build_latest_investigations.py
Re-render both page blocks from the committed JSON (no network):
                               python scripts/build_latest_investigations.py --render-only
Exit codes: 0 = success (changed or unchanged), 1 = fetch/parse failure
            or missing page markers (existing files are left untouched).
"""

import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zoneinfo import ZoneInfo

FEED_URL = "https://investigations.restoring-democracy.org/feed"  # hardcoded; do not parameterize
PUBLICATION_TZ = ZoneInfo("America/Chicago")  # Iowa calendar dates. Feed revisions stay in UTC.
CANONICAL_HOST = "investigations.restoring-democracy.org"
ALLOWED_LINK_HOSTS = {CANONICAL_HOST, "exposed1.substack.com"}
OUTPUT = Path("latest-investigations.json")
HOMEPAGE = Path("index.html")
JOURNALISM = Path("journalism/index.html")
MAX_ITEMS = 11
HOMEPAGE_ITEMS = 5  # rendered on the homepage: one lead story plus four recent headlines
JOURNALISM_ITEMS = 6  # rendered on /journalism/: the six newest headlines with dates
MAX_TITLE_LEN = 200
MAX_SUMMARY_LEN = 280
RENDER_SUMMARY_LEN = 600  # renderer guard; the importer already caps summaries lower
PUBLICATION_URL = f"https://{CANONICAL_HOST}"
POST_API_PREFIX = f"{PUBLICATION_URL}/api/v1/posts/"
MAX_CATEGORY_LEN = 100
MAX_BYTES = 2_000_000
TIMEOUT_SECONDS = 15
METADATA_TIMEOUT_SECONDS = 8

# Supporting/source posts remain available at the Investigations Desk, but they
# are not standalone publications and must not displace reporting in this feed.
SUPPORTING_TITLE_PREFIXES = ("evidence locker:",)
SUPPORTING_PATH_PREFIXES = ("/p/evidence-locker-",)

# Homepage block. Rows must match the markup built by the homepage refresh
# script (assets/js/latest-feed-v2.js) exactly; scripts/test_latest_feed_render.js
# enforces this.
FEED_LINK_PREFIX = f"https://{CANONICAL_HOST}/"
FEED_BLOCK_RE = re.compile(
    r"(?P<start>[ \t]*<!-- latest-feed:start\b[^\n]*-->\n)(?P<body>.*?)(?P<end>[ \t]*<!-- latest-feed:end -->)",
    re.DOTALL,
)
FEED_LIST_RE = re.compile(r'<div id="latest-feed"(?P<attrs>[^>]*)>')
FEED_REVISION_ATTR_RE = re.compile(r'\s+data-feed-revision="[^"]*"')
REVISION_FORMAT = "%Y-%m-%dT%H:%M:%SZ"
REVISION_RE = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\Z")
FEED_FALLBACK_HTML = (
    '<p class="feed-empty">'
    "Read the latest reporting in the investigations archive below.</p>"
)
RECENT_LABEL_HTML = '<h3 class="recent-label">More recent reporting</h3>'
LEAD_CTA_HTML = '<p class="lead-cta" aria-hidden="true">Read the investigation &rarr;</p>'
# Key Investigations block. Rows must match the markup built by
# /assets/js/pages/journalism-v2.js exactly; scripts/test_journalism_page.js
# enforces this.
JOURNALISM_BLOCK_RE = re.compile(
    r"(?P<start>[ \t]*<!-- journalism-feed:start\b[^\n]*-->\n)(?P<body>.*?)(?P<end>[ \t]*<!-- journalism-feed:end -->)",
    re.DOTALL,
)
JOURNALISM_LIST_RE = re.compile(r'<ol id="journalism-feed"(?P<attrs>[^>]*)>')
JOURNALISM_FALLBACK_HTML = (
    '<li class="desk-empty">'
    "Read the latest reporting in the investigations archive below.</li>"
)
ISO_DATE_RE = re.compile(r"(\d{4})-(\d{2})-(\d{2})\Z")
# AP-style month abbreviations, matching the dates on the homepage's curated cards.
AP_MONTHS = ("Jan.", "Feb.", "March", "April", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec.")

TAG_RE = re.compile(r"<[^>]*>")
POST_PATH_RE = re.compile(r"/p/([a-z0-9][a-z0-9-]{0,249})/?\Z")
PRELOADS_RE = re.compile(r'window\._preloads\s*=\s*JSON\.parse\(("(?:\\.|[^"\\])*")\)')


def strip_text(value: str | None, limit: int) -> str:
    """Remove markup, decode entities, collapse whitespace, truncate."""
    if not isinstance(value, str) or not value:
        return ""
    value = TAG_RE.sub("", value)
    value = html.unescape(value)
    value = re.sub(r"\s+", " ", value).strip()
    return value[:limit]


class PublicationRedirectHandler(HTTPRedirectHandler):
    """Keep redirects on the same allowlisted public publication hosts."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parts = urlsplit(newurl)
        if parts.scheme != "https" or parts.hostname not in ALLOWED_LINK_HOSTS:
            raise ValueError("Refusing redirect outside the publication")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_text(url: str, timeout: int = TIMEOUT_SECONDS) -> str:
    request = Request(
        url,
        headers={"User-Agent": "rdp-latest-feed-builder/2.0 (+https://restoring-democracy.org)"},
    )
    with build_opener(PublicationRedirectHandler()).open(request, timeout=timeout) as response:
        raw = response.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("Response exceeds the feed builder's size limit")
    return raw.decode("utf-8", "replace")


def valid_section_id(value) -> bool:
    return type(value) is int and value > 0


def cached_metadata(item: dict) -> dict:
    """Reuse only metadata produced by a successful section lookup, not legacy labels."""
    section_id = item.get("sectionId")
    category = strip_text(item.get("category"), MAX_CATEGORY_LEN)
    if valid_section_id(section_id) and item.get("categorySource") == "section" and category:
        return {"sectionId": section_id, "category": category, "categorySource": "section"}
    return {"sectionId": None, "category": "", "categorySource": ""}


class PreloadsParser(HTMLParser):
    """Read Substack's embedded JSON without executing page scripts."""

    def __init__(self):
        super().__init__()
        self.in_preloads = False
        self.chunks = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script":
            self.in_preloads = (
                attributes.get("id") == "preloads-json"
                and attributes.get("type") == "application/json"
            )

    def handle_data(self, data):
        if self.in_preloads:
            self.chunks.append(data)

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_preloads = False


def fetch_sections() -> dict[int, str]:
    """Resolve public section IDs from current or legacy embedded JSON."""
    raw = fetch_text(PUBLICATION_URL, METADATA_TIMEOUT_SECONDS)
    parser = PreloadsParser()
    parser.feed(raw)
    if parser.chunks:
        preloads = json.loads("".join(parser.chunks))
    else:
        match = PRELOADS_RE.search(raw)
        if not match:
            raise ValueError("Publication section data not found")
        preloads = json.loads(json.loads(match.group(1)))
    sections = preloads["pub"]["sections"]
    if not isinstance(sections, list):
        raise ValueError("Unexpected publication section data")
    names = {}
    for section in sections:
        if not isinstance(section, dict):
            continue
        section_id = section.get("id")
        name = strip_text(section.get("name"), MAX_CATEGORY_LEN)
        if valid_section_id(section_id) and name:
            names[section_id] = name
    return names


def enrich_item(item: dict, sections: dict[int, str], previous: dict) -> None:
    """Use the assigned section, even when tags or navigation groups differ.

    An explicit null section means unassigned. An unknown section stays blank;
    a failed lookup retains last-known metadata for this exact article instead.
    No body, tag, subscriber, or recipient data is saved in the output.
    """
    fallback = cached_metadata(previous)
    slug = POST_PATH_RE.fullmatch(urlsplit(item["link"]).path).group(1)
    try:
        post = json.loads(fetch_text(POST_API_PREFIX + slug, METADATA_TIMEOUT_SECONDS))
        if not isinstance(post, dict) or post.get("slug") != slug or "section_id" not in post:
            raise ValueError("Unexpected post metadata")
        section_id = post["section_id"]
        if section_id is not None and not valid_section_id(section_id):
            raise ValueError("Invalid post section ID")
        category = sections.get(section_id, "")
        if section_id is not None and not category:
            # A section-name lookup may fail independently of the post lookup.
            # Reuse a name only if its verified ID still matches the assignment.
            if fallback["sectionId"] == section_id:
                category = fallback["category"]
            else:
                print(f"Unresolved section {section_id} for {slug}; leaving category blank", file=sys.stderr)
        item.update({
            "sectionId": section_id,
            "category": category,
            "categorySource": "section" if category else "",
        })
    except Exception as exc:  # noqa: BLE001 - metadata failure must not stop RSS updates
        print(f"Section lookup failed for {slug}: {exc}; retaining last-known label", file=sys.stderr)
        item.update(fallback)


def normalize_link(raw: str) -> str | None:
    """Allowlist host, force https + canonical host, drop query/fragment."""
    try:
        parts = urlsplit(raw.strip())
    except ValueError:
        return None
    if parts.scheme != "https" or parts.hostname not in ALLOWED_LINK_HOSTS:
        return None
    if not POST_PATH_RE.fullmatch(parts.path):
        return None
    return urlunsplit(("https", CANONICAL_HOST, parts.path, "", ""))


def is_supporting_material(title: str, link: str) -> bool:
    """Identify companion/source pages that do not belong in publication feeds."""
    normalized_title = title.casefold().lstrip()
    path = urlsplit(link).path.casefold()
    return normalized_title.startswith(SUPPORTING_TITLE_PREFIXES) or path.startswith(
        SUPPORTING_PATH_PREFIXES
    )


def parse_revision(value) -> datetime | None:
    """Return the revision as an aware UTC datetime, or None if missing/malformed."""
    if not isinstance(value, str) or not REVISION_RE.fullmatch(value):
        return None
    try:
        return datetime.strptime(value, REVISION_FORMAT).replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def next_revision(previous) -> str:
    """A revision strictly later than the previous one, normally the current UTC second.

    Monotonic even if the runner clock lags the last build, so build order is
    always preserved.
    """
    now = utc_now().replace(microsecond=0)
    last = parse_revision(previous)
    if last is not None and now <= last:
        now = last + timedelta(seconds=1)
    return now.strftime(REVISION_FORMAT)


def _attr(value: str) -> str:
    return html.escape(value, quote=True)


def summarize(value: str | None) -> str:
    """Plain-text summary from the RSS description, cut at a word boundary."""
    text = strip_text(value, MAX_SUMMARY_LEN * 4)
    if len(text) <= MAX_SUMMARY_LEN:
        return text
    cut = text[:MAX_SUMMARY_LEN].rsplit(" ", 1)[0].rstrip(" ,;:\u2014\u2013-")
    return (cut or text[: MAX_SUMMARY_LEN - 1]) + "\u2026"


def display_date(date: str, label: str, with_year: bool) -> str:
    """"Dec. 3, 2026" (lead) or "Dec. 3" (list); the stored label if the date is unusable."""
    match = ISO_DATE_RE.match(date)
    if match:
        year, month, day = (int(part) for part in match.groups())
        if 1 <= month <= 12 and 1 <= day <= 31:
            return f"{AP_MONTHS[month - 1]} {day}" + (f", {year}" if with_year else "")
    return label


def render_feed_html(items) -> str:
    """Render the homepage lead story and recent list exactly as assets/js/latest-feed-v2.js does."""
    rows = []
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        title, link = item.get("title"), item.get("link")
        if not isinstance(title, str) or not title or not isinstance(link, str) or not link.startswith(FEED_LINK_PREFIX):
            continue
        date = item.get("date")
        label = item.get("dateLabel")
        category = item.get("category")
        date = date[:10] if isinstance(date, str) else ""
        label = label if isinstance(label, str) else ""
        category = (
            category.strip()[:MAX_CATEGORY_LEN]
            if item.get("categorySource") == "section" and isinstance(category, str)
            else ""
        )
        summary = item.get("summary")
        summary = summary.strip()[:RENDER_SUMMARY_LEN] if isinstance(summary, str) else ""
        anchor = f'<a href="{_attr(link)}" target="_blank" rel="noopener noreferrer" class="feed-link">'
        if not rows:
            rows.append(
                '<article class="lead-story">'
                + (
                    f'<p class="lead-kicker"><span class="sr-only">Category: </span>{html.escape(category)}</p>'
                    if category else ""
                )
                + f'<h3 class="lead-title font-serif">{anchor}{html.escape(title)}</a></h3>'
                f'<p class="lead-date"><time datetime="{_attr(date)}">'
                f"{html.escape(display_date(date, label, True))}</time></p>"
                + (f'<p class="lead-summary">{html.escape(summary)}</p>' if summary else "")
                + LEAD_CTA_HTML
                + "</article>"
            )
        else:
            rows.append(
                f"<li>{anchor}"
                f'<time class="recent-date" datetime="{_attr(date)}">'
                f"{html.escape(display_date(date, label, False))}</time>"
                f'<span class="recent-title font-serif">{html.escape(title)}</span>'
                "</a></li>"
            )
        if len(rows) >= HOMEPAGE_ITEMS:
            break
    if not rows:
        return FEED_FALLBACK_HTML
    if len(rows) == 1:
        return rows[0]
    return rows[0] + '<div class="recent">' + RECENT_LABEL_HTML + '<ul class="recent-list">' + "".join(rows[1:]) + "</ul></div>"


def render_journalism_html(items) -> str:
    """Render the Key Investigations list exactly as assets/js/pages/journalism-v2.js does."""
    rows = []
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        title, link = item.get("title"), item.get("link")
        if not isinstance(title, str) or not title or not isinstance(link, str) or not link.startswith(FEED_LINK_PREFIX):
            continue
        date = item.get("date")
        label = item.get("dateLabel")
        date = date[:10] if isinstance(date, str) else ""
        label = label if isinstance(label, str) else ""
        rows.append(
            f'<li><a href="{_attr(link)}" target="_blank" rel="noopener noreferrer" class="feed-link">'
            f'<time class="desk-date" datetime="{_attr(date)}">'
            f"{html.escape(display_date(date, label, True))}</time>"
            f'<span class="desk-title font-serif">{html.escape(title)}</span>'
            "</a></li>"
        )
        if len(rows) >= JOURNALISM_ITEMS:
            break
    return "".join(rows) if rows else JOURNALISM_FALLBACK_HTML


# Each page that shows the feed: where it lives, how its generated block and
# list element are found, how the list opens, and how its rows are rendered.
# The path is looked up when the page is synced, so tests can redirect it.
FEED_PAGES = (
    ("HOMEPAGE", FEED_BLOCK_RE, FEED_LIST_RE, '<div id="latest-feed"', "latest-feed", render_feed_html),
    ("JOURNALISM", JOURNALISM_BLOCK_RE, JOURNALISM_LIST_RE, '<ol id="journalism-feed"', "journalism-feed", render_journalism_html),
)


def prepare_page(spec, items, revision: str):
    """Return (path, current text, updated text) for one feed page without writing it.

    Raises ValueError when the markers or the list element are missing or
    duplicated, or the revision is malformed, so a template change can never
    silently drop the feed.
    """
    name, block_re, list_re, opening_tag, marker, render = spec
    path = globals()[name]
    if parse_revision(revision) is None:
        raise ValueError(f"invalid feed revision {revision!r}")
    page = path.read_text(encoding="utf-8")
    matches = list(block_re.finditer(page))
    if len(matches) != 1:
        raise ValueError(f"{path} must contain exactly one {marker}:start/end block")
    lists = list(list_re.finditer(page))
    if len(lists) != 1 or lists[0].end() > matches[0].start():
        raise ValueError(f'{path} must contain one {opening_tag}> enclosing the feed block')
    match, feed_list = matches[0], lists[0]
    indent = re.match(r"[ \t]*", match.group("end")).group(0)
    body = indent + render(items) + "\n"
    attrs = FEED_REVISION_ATTR_RE.sub("", feed_list.group("attrs"))
    opening = f'{opening_tag} data-feed-revision="{revision}"{attrs}>'
    updated = (
        page[: feed_list.start()] + opening + page[feed_list.end() : match.start("body")]
        + body + page[match.end("body") :]
    )
    return path, page, updated


def sync_pages(items, revision: str) -> list:
    """Write rendered rows and their revision into every feed page. Returns the changed paths.

    Every page is prepared before any is written: if one page's markers are
    missing, no page changes.
    """
    prepared = [prepare_page(spec, items, revision) for spec in FEED_PAGES]
    changed = []
    for path, page, updated in prepared:
        if updated != page:
            path.write_text(updated, encoding="utf-8")
            changed.append(path)
    return changed


def sync_homepage(items, revision: str) -> bool:
    """Write rendered rows and their revision into the homepage only. Returns True if changed."""
    path, page, updated = prepare_page(FEED_PAGES[0], items, revision)
    if updated == page:
        return False
    path.write_text(updated, encoding="utf-8")
    return True


def sync_journalism(items, revision: str) -> bool:
    """Write rendered rows and their revision into the Key Investigations page only."""
    path, page, updated = prepare_page(FEED_PAGES[1], items, revision)
    if updated == page:
        return False
    path.write_text(updated, encoding="utf-8")
    return True


def render_only() -> int:
    """Re-render both page blocks from the committed JSON and its revision, without network access."""
    try:
        data = json.loads(OUTPUT.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise ValueError(f"{OUTPUT} is not a feed object")
        changed = sync_pages(data.get("items", []), data.get("revision"))
    except (OSError, ValueError) as exc:
        print(f"Feed page render failed: {exc}", file=sys.stderr)
        return 1
    for path in changed:
        print(f"Updated {path} feed block.")
    if not changed:
        print("Feed page blocks already current.")
    return 0


def write_homepage(items, revision: str) -> int:
    """Write the feed into every feed page (the homepage and Key Investigations)."""
    try:
        changed = sync_pages(items, revision)
    except (OSError, ValueError) as exc:
        print(f"Feed page render failed: {exc}", file=sys.stderr)
        return 1
    for path in changed:
        print(f"Updated {path} feed block.")
    return 0


def main() -> int:
    if "--render-only" in sys.argv[1:]:
        return render_only()
    try:
        raw = fetch_text(FEED_URL)
    except Exception as exc:  # noqa: BLE001 - fail closed, keep last-good file
        print(f"Feed fetch failed: {exc}", file=sys.stderr)
        return 1

    head = raw[:4096].upper()
    if "<!DOCTYPE" in head or "<!ENTITY" in head:
        print("Refusing XML with DOCTYPE/ENTITY declarations", file=sys.stderr)
        return 1

    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        print(f"Feed parse failed: {exc}", file=sys.stderr)
        return 1

    items = []
    for item in root.iter("item"):
        title = strip_text(item.findtext("title"), MAX_TITLE_LEN)
        link = normalize_link(item.findtext("link") or "")
        summary = summarize(item.findtext("description"))
        if not title or not link:
            continue
        if is_supporting_material(title, link):
            continue
        date_iso = ""
        date_label = ""
        pub = (item.findtext("pubDate") or "").strip()
        if pub:
            try:
                parsed = parsedate_to_datetime(pub)
                if parsed.tzinfo is None:  # Treat -0000 as UTC regardless of the runner timezone.
                    parsed = parsed.replace(tzinfo=timezone.utc)
                parsed = parsed.astimezone(PUBLICATION_TZ)
                date_iso = parsed.date().isoformat()
                date_label = f"{parsed:%b} {parsed.day}"
            except (TypeError, ValueError):
                pass
        items.append(
            {
                "title": title,
                "link": link,
                "date": date_iso,
                "dateLabel": date_label,
                "summary": summary,
            }
        )
        if len(items) >= MAX_ITEMS:
            break

    if not items:
        print("No valid items parsed; keeping existing file", file=sys.stderr)
        return 1

    existing = {}
    if OUTPUT.exists():
        try:
            existing = json.loads(OUTPUT.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            pass  # corrupt or missing -> rewrite below
    if not isinstance(existing, dict):
        existing = {}
    previous_items = existing.get("items", [])
    if not isinstance(previous_items, list):
        previous_items = []
    previous = {
        item["link"]: item for item in previous_items
        if isinstance(item, dict) and isinstance(item.get("link"), str)
    }
    # Last-good labels also form a small section-name cache for new posts that
    # share a section. Refresh all current items so edits to assignments appear
    # even when the RSS titles and dates are unchanged.
    sections = {}
    for old in previous.values():
        metadata = cached_metadata(old)
        if metadata["category"]:
            sections[metadata["sectionId"]] = metadata["category"]
    try:
        sections = fetch_sections()
    except Exception as exc:  # noqa: BLE001 - use last-known names if publication lookup fails
        print(f"Publication section lookup failed: {exc}; using cached names", file=sys.stderr)
    for item in items:
        enrich_item(item, sections, previous.get(item["link"], {}))

    previous_revision = existing.get("revision")
    if existing.get("items") == items and parse_revision(previous_revision) is not None:
        print("Feed unchanged; nothing to write.")
        # Keep the revision; still repair a page block that drifted from the JSON.
        return write_homepage(items, previous_revision)

    # New or corrected items (or a legacy file without a revision): stamp a
    # newer revision. Render the pages first: if any page's markers are
    # missing, fail before the JSON changes so the committed files never disagree.
    revision = next_revision(previous_revision)
    status = write_homepage(items, revision)
    if status:
        return status
    payload = {"source": FEED_URL, "revision": revision, "items": items}
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT} with {len(items)} items.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
