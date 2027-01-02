"""Offline regression tests for feed updates and assigned Substack sections."""

import html
import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

import build_latest_investigations as feed


SECTION = 450391
SECTION_NAME = "Voting Rights & Election Systems"
REPO = Path(__file__).resolve().parent.parent
HOMEPAGE_TEMPLATE = (
    "<div id=\"latest-feed\">\n"
    "  <!-- latest-feed:start generated -->\n"
    "  <p>stale</p>\n"
    "  <!-- latest-feed:end -->\n"
    "</div>\n"
)
JOURNALISM_TEMPLATE = (
    "<ol id=\"journalism-feed\" class=\"desk-list\">\n"
    "  <!-- journalism-feed:start generated -->\n"
    "  <li>stale</li>\n"
    "  <!-- journalism-feed:end -->\n"
    "</ol>\n"
)


def rss(slugs=("supreme-court",), category="Brenna Bird", pub_date="Sat, 26 Sep 2026 02:28:47 GMT"):
    items = []
    for slug in slugs:
        items.append(
            f"<item><title>{html.escape(slug)}</title>"
            f"<link>{feed.PUBLICATION_URL}/p/{slug}</link>"
            f"<pubDate>{pub_date}</pubDate>"
            f"<category>{html.escape(category)}</category></item>"
        )
    return "<rss><channel>" + "".join(items) + "</channel></rss>"


def homepage(sections=None):
    if sections is None:
        sections = [{"id": SECTION, "name": SECTION_NAME}]
    data = {"pub": {"sections": sections}}
    return "window._preloads = JSON.parse(" + json.dumps(json.dumps(data)) + ");"


class FeedTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.output = Path(self.temp.name) / "latest-investigations.json"
        self.output_patch = patch.object(feed, "OUTPUT", self.output)
        self.output_patch.start()
        self.addCleanup(self.output_patch.stop)
        # Never let a test touch the real homepage.
        self.homepage = Path(self.temp.name) / "index.html"
        self.homepage.write_text(HOMEPAGE_TEMPLATE, encoding="utf-8")
        self.homepage_patch = patch.object(feed, "HOMEPAGE", self.homepage)
        self.homepage_patch.start()
        self.addCleanup(self.homepage_patch.stop)
        # Nor the real Key Investigations page.
        self.journalism = Path(self.temp.name) / "journalism.html"
        self.journalism.write_text(JOURNALISM_TEMPLATE, encoding="utf-8")
        self.journalism_patch = patch.object(feed, "JOURNALISM", self.journalism)
        self.journalism_patch.start()
        self.addCleanup(self.journalism_patch.stop)

    def previous(self, slug="supreme-court", category=SECTION_NAME, section=SECTION):
        return {
            "title": slug,
            "link": feed.PUBLICATION_URL + "/p/" + slug,
            "date": "2026-09-25",
            "dateLabel": "Sep 25",
            "sectionId": section,
            "category": category,
            "categorySource": "section",
        }

    def seed(self, items, revision=None):
        data = {"source": feed.FEED_URL, "items": items}
        if revision is not None:
            data["revision"] = revision
        self.output.write_text(json.dumps(data) + "\n")

    def at(self, stamp):
        """Freeze the builder's clock at an ISO UTC time."""
        frozen = datetime.strptime(stamp, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        clock = patch.object(feed, "utc_now", return_value=frozen)
        clock.start()
        self.addCleanup(clock.stop)

    def page_revision(self):
        return feed.FEED_LIST_RE.search(self.homepage.read_text(encoding="utf-8")).group("attrs")

    def run_build(self, raw=None, home=None, posts=None):
        calls = []
        posts = posts or {}

        def fetch(url, timeout=feed.TIMEOUT_SECONDS):
            calls.append(url)
            if url == feed.FEED_URL:
                result = rss() if raw is None else raw
            elif url == feed.PUBLICATION_URL:
                result = homepage() if home is None else home
            else:
                slug = url.removeprefix(feed.POST_API_PREFIX)
                result = posts.get(slug, {
                    "slug": slug, "section_id": SECTION,
                    "postTags": [{"name": "Brenna Bird"}, {"name": "voting rights"}],
                    "body_html": "This response body must never be stored.",
                })
                if isinstance(result, dict):
                    result = json.dumps(result)
            if isinstance(result, Exception):
                raise result
            return result

        with patch.object(feed, "fetch_text", side_effect=fetch), redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            result = feed.main()
        output = json.loads(self.output.read_text()) if self.output.exists() else None
        return result, output, calls

    def test_assigned_section_wins_over_first_tag_and_rss_category(self):
        code, data, _ = self.run_build()
        self.assertEqual(code, 0)
        item = data["items"][0]
        self.assertEqual(item["category"], SECTION_NAME)
        self.assertEqual(item["sectionId"], SECTION)
        self.assertEqual(item["categorySource"], "section")
        self.assertNotIn("body_html", item)
        self.assertNotIn("postTags", item)

    def test_current_embedded_json_resolves_new_christian_nationalism_section(self):
        section_id = 450383
        data = {"pub": {"sections": [{"id": section_id, "name": "Christian Nationalism"}]}}
        home = (
            "<script type='application/json' id='preloads-json'>"
            + json.dumps(data)
            + "</script><script>window._preloads = JSON.parse("
            "document.querySelector('#preloads-json').textContent)</script>"
        )
        code, output, _ = self.run_build(
            home=home,
            posts={"supreme-court": {"slug": "supreme-court", "section_id": section_id}},
        )
        self.assertEqual(code, 0)
        item = output["items"][0]
        self.assertEqual(item["sectionId"], section_id)
        self.assertEqual(item["category"], "Christian Nationalism")
        self.assertEqual(item["categorySource"], "section")
        self.assertIn("Christian Nationalism", self.homepage.read_text())

    def test_embedded_json_preserves_ampersands_and_ignores_other_scripts(self):
        data = {"pub": {"sections": [{"id": SECTION, "name": SECTION_NAME}]}}
        home = (
            '<script type="application/json">{"unrelated":true}</script>'
            '<script id="preloads-json" type="application/json">'
            + json.dumps(data)
            + '</script><script>throw new Error("must not execute")</script>'
        )
        _, output, _ = self.run_build(home=home)
        self.assertEqual(output["items"][0]["category"], SECTION_NAME)

    def test_malformed_embedded_json_retains_last_verified_section(self):
        self.seed([self.previous()])
        home = '<script id="preloads-json" type="application/json">{broken</script>'
        code, output, _ = self.run_build(home=home)
        self.assertEqual(code, 0)
        self.assertEqual(output["items"][0]["category"], SECTION_NAME)

    def test_failed_post_lookup_keeps_last_verified_label_but_updates_story(self):
        old = self.previous()
        old["title"] = "Old title"
        self.seed([old])
        code, data, _ = self.run_build(posts={"supreme-court": TimeoutError("offline")})
        self.assertEqual(code, 0)
        self.assertEqual(data["items"][0]["title"], "supreme-court")
        self.assertEqual(data["items"][0]["category"], SECTION_NAME)

    def test_new_story_imports_without_label_when_metadata_unavailable(self):
        code, data, _ = self.run_build(posts={"supreme-court": TimeoutError("offline")})
        self.assertEqual(code, 0)
        self.assertEqual(data["items"][0]["category"], "")

    def test_legacy_investigation_label_is_not_a_cached_section(self):
        old = self.previous(category="Investigation")
        del old["categorySource"]
        self.seed([old])
        _, data, _ = self.run_build(posts={"supreme-court": TimeoutError("offline")})
        self.assertEqual(data["items"][0]["category"], "")

    def test_failed_publication_lookup_uses_cached_section_for_new_story(self):
        self.seed([self.previous(slug="older")])
        _, data, _ = self.run_build(home=ValueError("changed HTML"))
        self.assertEqual(data["items"][0]["category"], SECTION_NAME)

    def test_new_section_id_cannot_inherit_old_category(self):
        self.seed([self.previous()])
        _, data, _ = self.run_build(posts={"supreme-court": {"slug": "supreme-court", "section_id": 999, "postTags": [{"name": "Immigration"}]}})
        self.assertEqual(data["items"][0]["sectionId"], 999)
        self.assertEqual(data["items"][0]["category"], "")

    def test_explicitly_unassigned_section_removes_old_label(self):
        self.seed([self.previous()])
        _, data, _ = self.run_build(posts={"supreme-court": {"slug": "supreme-court", "section_id": None, "postTags": [{"name": "Brenna Bird"}]}})
        self.assertIsNone(data["items"][0]["sectionId"])
        self.assertEqual(data["items"][0]["category"], "")

    def test_section_rename_refreshes_without_rss_change(self):
        self.seed([self.previous()])
        _, data, _ = self.run_build(home=homepage([{"id": SECTION, "name": "Renamed section"}]))
        self.assertEqual(data["items"][0]["category"], "Renamed section")

    def test_section_reassignment_refreshes_without_rss_change(self):
        self.seed([self.previous()])
        _, data, _ = self.run_build(home=homepage([{"id": 141602, "name": "Immigration"}]), posts={"supreme-court": {"slug": "supreme-court", "section_id": 141602}})
        self.assertEqual(data["items"][0]["category"], "Immigration")

    def test_missing_section_field_or_wrong_post_preserves_last_good_label(self):
        for bad in ({"slug": "supreme-court"}, {"slug": "other", "section_id": None}, {"slug": "supreme-court", "section_id": True}):
            with self.subTest(post=bad):
                self.seed([self.previous()])
                _, data, _ = self.run_build(posts={"supreme-court": bad})
                self.assertEqual(data["items"][0]["category"], SECTION_NAME)

    def test_sections_are_plain_text_and_whitespace_is_normalized(self):
        _, data, _ = self.run_build(home=homepage([{"id": SECTION, "name": " <b>Voting</b>  rights &amp; elections \n"}]))
        self.assertEqual(data["items"][0]["category"], "Voting rights & elections")

    def test_identical_run_does_not_rewrite_file(self):
        self.run_build()
        before = self.output.stat().st_mtime_ns
        code, _, _ = self.run_build()
        self.assertEqual(code, 0)
        self.assertEqual(self.output.stat().st_mtime_ns, before)

    def test_rss_failures_keep_entire_previous_file(self):
        self.seed([self.previous()])
        before = self.output.read_bytes()
        for raw in (TimeoutError("offline"), "<bad", "<rss/>", "<!DOCTYPE rss [<!ENTITY x 'x'>]><rss/>"):
            with self.subTest(raw=raw):
                code, _, calls = self.run_build(raw=raw)
                self.assertEqual(code, 1)
                self.assertEqual(self.output.read_bytes(), before)
                self.assertEqual(calls, [feed.FEED_URL])

    def test_supporting_posts_and_items_beyond_limit_do_not_trigger_lookups(self):
        slugs = ["evidence-locker-court"] + [f"article-{i}" for i in range(14)]
        _, data, calls = self.run_build(raw=rss(slugs))
        self.assertEqual(len(data["items"]), feed.MAX_ITEMS)
        self.assertEqual(len(calls), feed.MAX_ITEMS + 2)
        self.assertNotIn(feed.POST_API_PREFIX + "evidence-locker-court", calls)
        self.assertNotIn(feed.POST_API_PREFIX + "article-11", calls)

    def test_corrupt_cache_is_replaced(self):
        self.output.write_text("[null]")
        code, data, _ = self.run_build()
        self.assertEqual(code, 0)
        self.assertEqual(data["items"][0]["category"], SECTION_NAME)

    def test_links_cannot_supply_arbitrary_metadata_urls(self):
        for link in ("https://example.com/p/foo", "http://exposed1.substack.com/p/foo", feed.PUBLICATION_URL + "/p/foo/bar", feed.PUBLICATION_URL + "/p/../api", "https://[invalid/p/foo"):
            self.assertIsNone(feed.normalize_link(link))
        self.assertEqual(feed.normalize_link("https://exposed1.substack.com/p/foo?tracking=1#comments"), feed.PUBLICATION_URL + "/p/foo")

    def test_redirects_cannot_leave_publication(self):
        handler = feed.PublicationRedirectHandler()
        with self.assertRaises(ValueError):
            handler.redirect_request(None, None, 302, "", {}, "https://example.com/private")


    def test_build_renders_homepage_block_and_second_run_is_a_no_op(self):
        code, data, _ = self.run_build(raw=rss(["first-story", "second-story"]))
        self.assertEqual(code, 0)
        page = self.homepage.read_text(encoding="utf-8")
        self.assertNotIn("<p>stale</p>", page)
        self.assertIn(feed.render_feed_html(data["items"]), page)
        self.assertEqual(page.count('class="feed-link"'), 2)
        self.assertEqual(page.count('<article class="lead-story">'), 1)
        self.assertEqual(page.count('<ul class="recent-list">'), 1)
        self.assertTrue(page.endswith("  <!-- latest-feed:end -->\n</div>\n"))
        before = self.homepage.stat().st_mtime_ns
        self.run_build(raw=rss(["first-story", "second-story"]))
        self.assertEqual(self.homepage.stat().st_mtime_ns, before)

    def test_unchanged_feed_still_repairs_a_drifted_homepage_block(self):
        self.run_build()
        self.homepage.write_text(HOMEPAGE_TEMPLATE, encoding="utf-8")
        code, _, _ = self.run_build()
        self.assertEqual(code, 0)
        self.assertNotIn("<p>stale</p>", self.homepage.read_text(encoding="utf-8"))

    def test_feed_failure_leaves_homepage_untouched(self):
        code, _, _ = self.run_build(raw=TimeoutError("offline"))
        self.assertEqual(code, 1)
        self.assertEqual(self.homepage.read_text(encoding="utf-8"), HOMEPAGE_TEMPLATE)

    def test_missing_markers_fail_closed_before_json_changes(self):
        for page in ("<div id=\"latest-feed\"></div>\n", HOMEPAGE_TEMPLATE * 2):
            with self.subTest(page=page[:40]):
                self.homepage.write_text(page, encoding="utf-8")
                code, data, _ = self.run_build()
                self.assertEqual(code, 1)
                self.assertIsNone(data)
                self.assertEqual(self.homepage.read_text(encoding="utf-8"), page)

    def test_render_escapes_text_and_drops_unsafe_or_unassigned_fields(self):
        items = [
            {"title": '<img src=x onerror=alert(1)> & "quotes"', "link": feed.PUBLICATION_URL + "/p/a?x=\"1\"",
             "date": "2026-10-29T12:00:00Z", "dateLabel": "Oct 29", "category": " A & B ", "categorySource": "section"},
            {"title": "Legacy label", "link": feed.PUBLICATION_URL + "/p/b", "category": "Investigation"},
            {"title": "Off-site", "link": "https://example.com/p/c"},
            {"title": "", "link": feed.PUBLICATION_URL + "/p/d"},
            "not an item",
        ]
        out = feed.render_feed_html(items)
        self.assertNotIn("<img", out)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;", out)
        self.assertIn('href="' + feed.PUBLICATION_URL + '/p/a?x=&quot;1&quot;"', out)
        self.assertIn('datetime="2026-10-29"', out)
        self.assertIn('<p class="lead-kicker"><span class="sr-only">Category: </span>A &amp; B</p>', out)
        self.assertIn(">Oct. 29, 2026</time>", out)
        self.assertNotIn(">Investigation<", out)
        self.assertNotIn("example.com", out)
        self.assertEqual(out.count('class="feed-link"'), 2)
        self.assertTrue(out.startswith('<article class="lead-story">'))

    def test_lead_story_carries_date_section_and_summary_and_is_not_repeated(self):
        items = [
            {"title": "Newest", "link": feed.PUBLICATION_URL + "/p/newest", "date": "2026-12-03", "dateLabel": "Dec 3",
             "category": "Surveillance", "categorySource": "section", "summary": " Why it <b>matters</b> & more. "},
            {"title": "Older", "link": feed.PUBLICATION_URL + "/p/older", "date": "2026-09-05", "dateLabel": "Sep 5",
             "category": "Elections", "categorySource": "section", "summary": "Not shown in the list."},
        ]
        out = feed.render_feed_html(items)
        lead, _, recent = out.partition("</article>")
        self.assertIn('<h3 class="lead-title font-serif"><a href="' + feed.PUBLICATION_URL + '/p/newest"', lead)
        self.assertIn('<time datetime="2026-12-03">Dec. 3, 2026</time>', lead)
        self.assertIn('<p class="lead-summary">Why it &lt;b&gt;matters&lt;/b&gt; &amp; more.</p>', lead)
        self.assertEqual(out.count("/p/newest"), 1)
        self.assertNotIn("/p/older", lead)
        self.assertIn('<time class="recent-date" datetime="2026-09-05">Sept. 5</time>', recent)
        self.assertNotIn("Not shown in the list.", out)
        self.assertNotIn("Elections", out)

    def test_lead_story_without_section_summary_or_usable_date_still_renders(self):
        out = feed.render_feed_html([
            {"title": "Bare", "link": feed.PUBLICATION_URL + "/p/bare", "date": "", "dateLabel": "Dec 3"},
        ])
        self.assertNotIn("lead-kicker", out)
        self.assertNotIn("lead-summary", out)
        self.assertNotIn("recent-list", out)
        self.assertIn('<time datetime="">Dec 3</time>', out)
        self.assertTrue(out.endswith(feed.LEAD_CTA_HTML + "</article>"))

    def test_summary_comes_from_the_rss_description_as_plain_text(self):
        self.assertEqual(feed.summarize(" <p>Plate readers &amp; phones.</p>\n "), "Plate readers & phones.")
        self.assertEqual(feed.summarize(None), "")
        long = feed.summarize("word " * 200)
        self.assertLessEqual(len(long), feed.MAX_SUMMARY_LEN + 1)
        self.assertTrue(long.endswith("word\u2026"))
        raw = rss(["first-story"]).replace("</title>", "</title><description><![CDATA[A <em>short</em> subtitle.]]></description>", 2)
        _, data, _ = self.run_build(raw=raw)
        self.assertEqual(data["items"][0]["summary"], "A short subtitle.")
        self.assertIn('<p class="lead-summary">A short subtitle.</p>', self.homepage.read_text(encoding="utf-8"))

    def test_render_limits_rows_and_falls_back_when_empty(self):
        many = [{"title": f"t{i}", "link": f"{feed.PUBLICATION_URL}/p/t{i}"} for i in range(15)]
        self.assertEqual(feed.render_feed_html(many).count('class="feed-link"'), feed.HOMEPAGE_ITEMS)
        for empty in ([], None, [{"title": "x", "link": "https://example.com/p/x"}]):
            self.assertEqual(feed.render_feed_html(empty), feed.FEED_FALLBACK_HTML)

    def render_only(self):
        with patch.object(feed, "fetch_text", side_effect=AssertionError("network used")), \
                patch.object(feed, "utc_now", side_effect=AssertionError("clock used")), \
                patch.object(feed.sys, "argv", ["build", "--render-only"]), \
                redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            return feed.main()

    def test_render_only_uses_committed_json_and_revision_without_network(self):
        self.seed([self.previous()], revision="2026-10-29T01:02:21Z")
        json_before = self.output.read_bytes()
        self.assertEqual(self.render_only(), 0)
        page = self.homepage.read_text(encoding="utf-8")
        self.assertIn("/p/supreme-court", page)
        self.assertIn('data-feed-revision="2026-10-29T01:02:21Z"', page)
        self.assertEqual(self.output.read_bytes(), json_before)
        before = self.homepage.stat().st_mtime_ns
        self.assertEqual(self.render_only(), 0)
        self.assertEqual(self.homepage.stat().st_mtime_ns, before)

    def test_render_only_refuses_json_without_a_valid_revision(self):
        for revision in (None, "", "2026-10-29", "2026-10-29T01:02:21+00:00", "2026-13-40T99:99:99Z", 1730163741):
            with self.subTest(revision=revision):
                self.seed([self.previous()], revision=revision)
                self.assertEqual(self.render_only(), 1)
                self.assertEqual(self.homepage.read_text(encoding="utf-8"), HOMEPAGE_TEMPLATE)

    # Feed revision: one shared, monotonic generation stamp for JSON and HTML.

    def test_new_feed_stamps_the_same_revision_into_json_and_homepage(self):
        self.at("2026-11-14T03:00:00Z")
        _, data, _ = self.run_build()
        self.assertEqual(data["revision"], "2026-11-14T03:00:00Z")
        self.assertIn('data-feed-revision="2026-11-14T03:00:00Z"', self.page_revision())

    def test_unchanged_build_keeps_revision_and_rewrites_nothing(self):
        self.at("2026-11-14T03:00:00Z")
        self.run_build()
        json_before, page_before = self.output.read_bytes(), self.homepage.read_bytes()
        mtimes = (self.output.stat().st_mtime_ns, self.homepage.stat().st_mtime_ns)
        self.at("2026-11-14T06:00:00Z")  # next scheduled run, same content
        code, data, _ = self.run_build()
        self.assertEqual(code, 0)
        self.assertEqual(data["revision"], "2026-11-14T03:00:00Z")
        self.assertEqual((self.output.read_bytes(), self.homepage.read_bytes()), (json_before, page_before))
        self.assertEqual((self.output.stat().st_mtime_ns, self.homepage.stat().st_mtime_ns), mtimes)

    def test_corrected_headline_gets_a_newer_revision(self):
        self.seed([self.previous()], revision="2026-11-14T03:00:00Z")
        self.at("2026-11-14T06:00:00Z")
        _, data, _ = self.run_build(raw=rss(["supreme-court"]).replace(">supreme-court<", ">supreme-court (corrected)<"))
        self.assertEqual(data["items"][0]["title"], "supreme-court (corrected)")
        self.assertEqual(data["revision"], "2026-11-14T06:00:00Z")
        self.assertIn('data-feed-revision="2026-11-14T06:00:00Z"', self.page_revision())

    def test_publication_date_uses_iowa_midnight_in_winter_and_summer(self):
        for pub_date, iso, label, display in (
            ("Sat, 02 Jan 2027 01:34:00 GMT", "2027-01-01", "Jan 1", "Jan. 1, 2027"),
            ("Sat, 02 Jan 2027 01:34:00 -0000", "2027-01-01", "Jan 1", "Jan. 1, 2027"),
            ("Sat, 02 Jan 2027 00:15:00 -0500", "2027-01-01", "Jan 1", "Jan. 1, 2027"),
            ("Fri, 01 Jan 2027 05:59:59 GMT", "2026-12-31", "Dec 31", "Dec. 31, 2026"),
            ("Fri, 01 Jan 2027 06:00:00 GMT", "2027-01-01", "Jan 1", "Jan. 1, 2027"),
            ("Fri, 02 Jul 2027 04:59:59 GMT", "2027-07-01", "Jul 1", "July 1, 2027"),
            ("Fri, 02 Jul 2027 05:00:00 GMT", "2027-07-02", "Jul 2", "July 2, 2027"),
        ):
            with self.subTest(pub_date=pub_date):
                code, data, _ = self.run_build(raw=rss(pub_date=pub_date))
                self.assertEqual(code, 0)
                item = data["items"][0]
                self.assertEqual((item["date"], item["dateLabel"]), (iso, label))
                for page in (self.homepage, self.journalism):
                    self.assertIn(f'datetime="{iso}">{display}</time>', page.read_text())

    def test_revision_follows_build_order_not_article_dates(self):
        # The RSS item was published Sept. 25 in Iowa; the revision is when the build ran.
        self.at("2026-11-14T03:00:00Z")
        _, data, _ = self.run_build()
        self.assertEqual(data["items"][0]["date"], "2026-09-25")
        self.assertEqual(data["revision"], "2026-11-14T03:00:00Z")

    def test_revision_never_moves_backwards_when_the_runner_clock_lags(self):
        self.seed([self.previous(slug="older")], revision="2026-11-14T03:00:00Z")
        self.at("2026-11-14T02:00:00Z")
        _, data, _ = self.run_build()
        self.assertEqual(data["revision"], "2026-11-14T03:00:01Z")

    def test_legacy_json_without_revision_gets_one_once(self):
        self.seed([self.previous()])  # same items as the feed, no revision
        self.at("2026-11-14T03:00:00Z")
        _, data, _ = self.run_build()
        self.assertEqual(data["revision"], "2026-11-14T03:00:00Z")
        self.at("2026-11-14T06:00:00Z")
        _, data, _ = self.run_build()
        self.assertEqual(data["revision"], "2026-11-14T03:00:00Z")

    def test_homepage_without_feed_list_element_fails_closed(self):
        page = HOMEPAGE_TEMPLATE.replace('<div id="latest-feed">', '<div id="other">')
        self.homepage.write_text(page, encoding="utf-8")
        code, data, _ = self.run_build()
        self.assertEqual(code, 1)
        self.assertIsNone(data)
        self.assertEqual(self.homepage.read_text(encoding="utf-8"), page)

    # Key Investigations: the same feed and revision, six dated headlines.

    def test_build_renders_journalism_block_with_the_same_revision(self):
        self.at("2026-11-14T03:00:00Z")
        slugs = [f"story-{i}" for i in range(8)]
        code, data, _ = self.run_build(raw=rss(slugs))
        self.assertEqual(code, 0)
        page = self.journalism.read_text(encoding="utf-8")
        self.assertNotIn("<li>stale</li>", page)
        self.assertIn(feed.render_journalism_html(data["items"]), page)
        self.assertEqual(page.count('class="feed-link"'), feed.JOURNALISM_ITEMS)
        self.assertIn("/p/story-5", page)
        self.assertNotIn("/p/story-6", page)
        self.assertIn('<time class="desk-date" datetime="2026-09-25">Sept. 25, 2026</time>', page)
        self.assertIn('<ol id="journalism-feed" data-feed-revision="2026-11-14T03:00:00Z" class="desk-list">', page)
        self.assertIn('data-feed-revision="2026-11-14T03:00:00Z"', self.page_revision())
        self.assertTrue(page.endswith("  <!-- journalism-feed:end -->\n</ol>\n"))
        before = self.journalism.stat().st_mtime_ns
        self.at("2026-11-14T06:00:00Z")
        self.run_build(raw=rss(slugs))
        self.assertEqual(self.journalism.stat().st_mtime_ns, before)

    def test_missing_journalism_markers_change_no_file(self):
        for page in ("<ol id=\"journalism-feed\"></ol>\n", JOURNALISM_TEMPLATE * 2,
                     JOURNALISM_TEMPLATE.replace('<ol id="journalism-feed"', '<ol id="other"')):
            with self.subTest(page=page[:40]):
                self.journalism.write_text(page, encoding="utf-8")
                code, data, _ = self.run_build()
                self.assertEqual(code, 1)
                self.assertIsNone(data)
                self.assertEqual(self.journalism.read_text(encoding="utf-8"), page)
                self.assertEqual(self.homepage.read_text(encoding="utf-8"), HOMEPAGE_TEMPLATE)

    def test_render_only_renders_both_pages(self):
        self.seed([self.previous()], revision="2026-10-29T01:02:21Z")
        self.assertEqual(self.render_only(), 0)
        for path in (self.homepage, self.journalism):
            page = path.read_text(encoding="utf-8")
            self.assertIn("/p/supreme-court", page)
            self.assertIn('data-feed-revision="2026-10-29T01:02:21Z"', page)

    def test_journalism_render_limits_rows_escapes_and_falls_back(self):
        many = [{"title": f"t{i}", "link": f"{feed.PUBLICATION_URL}/p/t{i}", "date": "2026-12-03"} for i in range(15)]
        rendered = feed.render_journalism_html(many)
        self.assertEqual(rendered.count('class="feed-link"'), 6)
        self.assertIn(">Dec. 3, 2026</time>", rendered)
        evil = [{"title": "<b>x</b>", "link": f'{feed.PUBLICATION_URL}/p/x"y', "date": "bad", "dateLabel": "Dec 3"}]
        rendered = feed.render_journalism_html(evil)
        self.assertNotIn("<b>", rendered)
        self.assertIn('/p/x&quot;y"', rendered)
        self.assertIn('datetime="bad">Dec 3</time>', rendered)
        for empty in ([], None, [{"title": "x", "link": "https://example.com/p/x"}]):
            self.assertEqual(feed.render_journalism_html(empty), feed.JOURNALISM_FALLBACK_HTML)

    def test_sync_rejects_malformed_revision(self):
        with self.assertRaises(ValueError):
            feed.sync_homepage([self.previous()], "not-a-revision")
        self.assertEqual(self.homepage.read_text(encoding="utf-8"), HOMEPAGE_TEMPLATE)


class CommittedHomepageTests(unittest.TestCase):
    def test_committed_homepage_block_matches_committed_json(self):
        """index.html must show exactly the committed feed; regenerate with --render-only."""
        data = json.loads((REPO / "latest-investigations.json").read_text(encoding="utf-8"))
        page = (REPO / "index.html").read_text(encoding="utf-8")
        matches = list(feed.FEED_BLOCK_RE.finditer(page))
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches[0].group("body").strip(), feed.render_feed_html(data["items"]))
        self.assertIsNotNone(feed.parse_revision(data.get("revision")))
        self.assertIn(f'data-feed-revision="{data["revision"]}"', feed.FEED_LIST_RE.search(page).group(0))

    def test_committed_journalism_block_matches_committed_json(self):
        """journalism/index.html must show exactly the committed feed; regenerate with --render-only."""
        data = json.loads((REPO / "latest-investigations.json").read_text(encoding="utf-8"))
        page = (REPO / "journalism" / "index.html").read_text(encoding="utf-8")
        matches = list(feed.JOURNALISM_BLOCK_RE.finditer(page))
        self.assertEqual(len(matches), 1)
        self.assertEqual(matches[0].group("body").strip(), feed.render_journalism_html(data["items"]))
        self.assertIn(f'data-feed-revision="{data["revision"]}"', feed.JOURNALISM_LIST_RE.search(page).group(0))


if __name__ == "__main__":
    unittest.main()
