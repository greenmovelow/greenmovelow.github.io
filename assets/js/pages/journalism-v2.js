/* Page script for /journalism/ as it is now: the shared header, share
   controls with a status line, a back-to-top control, and the refresh of the
   Latest Investigations list. HTML and JavaScript are cached separately, so
   this script has its own path; a page that asks for it always gets it.
   /assets/js/pages/journalism.js and /assets/js/pages/journalism-2.js are the
   previous page's scripts, left unchanged at their old paths for cached
   copies of the previous page (whose list rows they render). A later change
   that an earlier page could not run with gets a new file
   (journalism-v3.js), with this one left in place the same way.

   This script stores nothing and records nothing. Its one network request is
   the same-origin /latest-investigations.json. It writes to the clipboard
   only when a reader presses a share control, and never reads from it. The
   header wordmark is a plain link home; nothing here touches it. The page's
   aggregate readership count is GoatCounter's own script, loaded separately
   by the page, as on other public pages. */
    const nav = document.querySelector('.nav-bar');
    window.addEventListener('scroll', () => { nav.classList.toggle('scrolled', window.scrollY > 20); }, { passive: true });
    /* Mobile menu: while it is closed its controls are inert and hidden from
       assistive technology; Escape closes it and returns focus to the toggle. */
    const toggle = document.getElementById('mobile-toggle');
    const menu = document.getElementById('mobile-menu');
    function setMobileMenuOpen(open) {
      menu.classList.toggle('open', open);
      menu.inert = !open;
      menu.setAttribute('aria-hidden', String(!open));
      toggle.setAttribute('aria-expanded', String(open));
    }
    toggle.addEventListener('click', () => setMobileMenuOpen(!menu.classList.contains('open')));
    menu.querySelectorAll('a, button').forEach(item => item.addEventListener('click', () => setMobileMenuOpen(false)));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      hideShareLink();
      if (menu.classList.contains('open')) {
        setMobileMenuOpen(false);
        toggle.focus();
      }
    });
    /* Back to top appears past 600px. While hidden it is inert, so it is
       neither a tab stop nor announced. Activating it moves keyboard focus
       to the page title, so the next Tab continues from the top of the
       page rather than from the footer. */
    const btt = document.getElementById('back-to-top');
    const pageTitle = document.getElementById('page-title');
    function syncBackToTop() {
      const shown = window.scrollY > 600;
      btt.classList.toggle('show', shown);
      if (shown) btt.removeAttribute('inert');
      else btt.setAttribute('inert', '');
    }
    window.addEventListener('scroll', syncBackToTop, { passive: true });
    /* The first check waits for load: reading scrollY while the page is still
       being laid out forces an early layout pass and delays first paint. The
       scroll listener above is already live, so a restored scroll position
       is picked up either way. */
    if (document.readyState === 'complete') syncBackToTop();
    else window.addEventListener('load', syncBackToTop, { once: true });
    /* Readers who ask for reduced motion go straight to the top. */
    const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    btt.addEventListener('click', () => {
      if (pageTitle && typeof pageTitle.focus === 'function') pageTitle.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: reduceMotion && reduceMotion.matches ? 'auto' : 'smooth' });
    });
    /* A short message in a polite live region, cleared after five seconds. */
    const statusTimers = new Map();
    function announce(region, message) {
      if (!region) return;
      region.textContent = message;
      clearTimeout(statusTimers.get(region));
      statusTimers.set(region, setTimeout(() => { region.textContent = ''; }, 5000));
    }
    function selectContents(element) {
      const selection = window.getSelection && window.getSelection();
      if (!element || !selection || !document.createRange) return false;
      const range = document.createRange();
      range.selectNodeContents(element);
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    }
    /* Share: the header's share controls call shareThisPage() through
       /assets/js/actions.js. Only the page's canonical public address is
       shared, never the address bar's, so no query string or fragment a
       reader arrived with (such as a link to one section) is passed on.
       Native share sheet first, then the clipboard; the outcome is written to
       #share-status. If neither is available, the status line shows that same
       canonical address, selected, for the reader to copy by hand. */
    const canonical = document.querySelector('link[rel="canonical"]');
    const SHARE_URL = (canonical && canonical.getAttribute('href')) || 'https://restoring-democracy.org/journalism/';
    const shareStatus = document.getElementById('share-status');
    /* The address shown for manual copying stays until the reader presses
       Escape, taps or clicks elsewhere, or shares again. The press that
       opened it does not close it, and a press on the message itself selects
       the address again. */
    let shareLinkShown = false;
    let shareLinkArmed = false;
    function showShareLink() {
      if (!shareStatus) return;
      clearTimeout(statusTimers.get(shareStatus));
      shareStatus.textContent = 'Sharing is not available here. Copy this link: ';
      const link = document.createElement('span');
      link.className = 'share-url';
      link.textContent = SHARE_URL;
      shareStatus.appendChild(link);
      selectContents(link);
      shareLinkShown = true;
      shareLinkArmed = false;
      setTimeout(() => { shareLinkArmed = true; }, 0);
    }
    function hideShareLink() {
      if (!shareLinkShown) return;
      shareStatus.textContent = '';
      shareLinkShown = false;
    }
    document.addEventListener('click', event => {
      if (!shareLinkShown) return;
      if (shareStatus.contains(event.target)) selectContents(shareStatus.querySelector('.share-url'));
      else if (shareLinkArmed) hideShareLink();
    });
    async function shareThisPage() {
      hideShareLink();
      const shareData = { title: document.title, url: SHARE_URL };
      if (navigator.share) {
        try { await navigator.share(shareData); announce(shareStatus, 'Shared successfully.'); return; }
        catch (error) { if (error && error.name === 'AbortError') return; }
      }
      try {
        await navigator.clipboard.writeText(SHARE_URL);
        announce(shareStatus, 'Link copied to clipboard.');
      } catch (error) {
        showShareLink();
      }
    }

    /* Latest investigations: refreshes the six rows that
       scripts/build_latest_investigations.py pre-renders into #journalism-feed
       from the same-origin /latest-investigations.json (built on a schedule by
       .github/workflows/latest-investigations.yml), with the homepage's
       revision rule (assets/js/latest-feed-v2.js). Either copy can be stale
       because of CDN and browser caching, so both carry the builder's feed
       revision: data-feed-revision on the list and "revision" in the JSON. The
       rows are replaced only when the JSON revision is valid and strictly
       newer than the page's, and its rows differ; an older, equal, missing or
       malformed revision never replaces what is shown. On ANY failure (missing
       file, bad JSON, empty items) the pre-rendered rows stay untouched. The
       archive link sits outside the list. The markup must match
       render_journalism_html() in the builder; see
       scripts/test_journalism_page.js. */
    (function () {
      var ENDPOINT = '/latest-investigations.json';
      var LINK_PREFIX = 'https://investigations.restoring-democracy.org/';
      var SHOWN = 6;
      var list = document.getElementById('journalism-feed');
      var feedStatus = document.getElementById('feed-status');
      if (!list || typeof fetch !== 'function') return;
      function esc(s) { var p = document.createElement('span'); p.textContent = String(s); return p.innerHTML.replace(/"/g, '&quot;'); }
      var AP_MONTHS = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
      // "Dec. 3, 2026"; the stored label if the date is unusable.
      function displayDate(dt, label) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dt), month = m ? +m[2] : 0, day = m ? +m[3] : 0;
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return AP_MONTHS[month - 1] + ' ' + day + ', ' + (+m[1]);
        return label;
      }
      function text(el) { return el ? el.textContent : ''; }
      function rowKey(link, dt, dateText, title) { return [link, dt, dateText, title].join('\u0001'); }
      // Feed revision "YYYY-MM-DDTHH:MM:SSZ" -> ms, or NaN when missing/malformed.
      function revisionTime(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v) ? Date.parse(v) : NaN; }
      var shownRevision = revisionTime(list.getAttribute('data-feed-revision'));
      // What the reader already sees, read from the pre-rendered rows.
      var shown = [].map.call(list.querySelectorAll('a.feed-link'), function (a) {
        var time = a.querySelector('time');
        return rowKey(a.getAttribute('href'), time ? time.getAttribute('datetime') : '', text(time), text(a.querySelector('.desk-title')));
      }).join('\u0002');
      fetch(ENDPOINT)
        .then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (data) {
          var revision = data && data.revision;
          var jsonRevision = revisionTime(revision);
          // With rows on screen, only a demonstrably newer feed may replace them.
          // (With no rows, i.e. the no-feed fallback, any valid feed is an improvement.)
          if (shown && !(jsonRevision > shownRevision)) return;
          var items = ((data && data.items) || []).filter(function (it) {
            return it && typeof it.title === 'string' && it.title
              && typeof it.link === 'string' && it.link.indexOf(LINK_PREFIX) === 0;
          }).slice(0, SHOWN).map(function (it) {
            var dt = typeof it.date === 'string' ? it.date.slice(0, 10) : '';
            return { link: it.link, title: it.title, dt: dt, dateText: displayDate(dt, typeof it.dateLabel === 'string' ? it.dateLabel : '') };
          });
          if (!items.length) throw 0;
          var latest = items.map(function (it) { return rowKey(it.link, it.dt, it.dateText, it.title); }).join('\u0002');
          if (latest === shown) { list.setAttribute('data-feed-revision', revision); return; } // Same rows: no DOM change.
          list.innerHTML = items.map(function (it) {
            return '<li><a href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer" class="feed-link">'
              + '<time class="desk-date" datetime="' + esc(it.dt) + '">' + esc(it.dateText) + '</time>'
              + '<span class="desk-title font-serif">' + esc(it.title) + '</span>'
              + '</a></li>';
          }).join('');
          if (!isNaN(jsonRevision)) list.setAttribute('data-feed-revision', revision);
          if (feedStatus) feedStatus.textContent = 'Latest investigations updated.';
        })
        .catch(function () { /* Keep the pre-rendered rows or fallback message. */ });
    })();
