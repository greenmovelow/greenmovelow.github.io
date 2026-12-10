/* Moved from /index.html (inline script 2) so the site CSP can omit 'unsafe-inline'. */
    /* VERSIONED ASSET. This file renders the homepage's lead-story markup
       (.lead-story / .recent-list). The homepage HTML and its scripts are cached
       separately (browsers and the CDN keep each for hours), so a page can meet
       a script from a different deploy. A renderer whose markup is incompatible
       with the previous homepage therefore gets a new path instead of replacing
       the old file: this page asks for latest-feed-v2.js, while a cached copy of
       the previous homepage keeps getting the row renderer it was built for at
       /assets/js/latest-feed.js. Do not point index.html at the legacy path, and
       give the next incompatible markup change a -v3 file. See README.md. */
    /* Latest feed — refreshes the rows that scripts/build_latest_investigations.py
       pre-renders into #latest-feed (the lead story and a short list of recent
       headlines) from the same-origin /latest-investigations.json
       (built on a schedule by .github/workflows/latest-investigations.yml from the
       Investigations Desk RSS feed and public section metadata). No CORS involved.
       Either copy can be stale because of CDN and browser caching, so both carry
       the builder's feed revision (UTC generation time): data-feed-revision on
       #latest-feed and "revision" in the JSON. The rows are replaced only when the
       JSON revision is valid and strictly newer than the page's, and its rows
       differ; an older, equal, missing or malformed revision never replaces what
       is shown. On ANY failure — missing file, bad JSON, empty items — the
       pre-rendered rows (or the fallback message) stay untouched. The archive link
       sits outside #latest-feed, so rendering never duplicates or removes it.
       The markup must match render_feed_html() in the builder; see
       scripts/test_latest_feed_render.js. data-cfasync="false" stops Cloudflare
       Rocket Loader from deferring this script until after the load event. */
    (function () {
      var ENDPOINT = '/latest-investigations.json';
      var LINK_PREFIX = 'https://investigations.restoring-democracy.org/';
      var list = document.getElementById('latest-feed');
      var statusEl = document.getElementById('feed-status');
      if (!list || !('fetch' in window)) return;
      function esc(s){ var p=document.createElement('span'); p.textContent=String(s); return p.innerHTML.replace(/"/g, '&quot;'); }
      var SHOWN = 5; // one lead story plus four recent headlines
      var AP_MONTHS = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
      // "Dec. 3, 2026" (lead) or "Dec. 3" (list); the stored label if the date is unusable.
      function displayDate(dt, label, withYear){
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dt), month = m ? +m[2] : 0, day = m ? +m[3] : 0;
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return AP_MONTHS[month - 1] + ' ' + day + (withYear ? ', ' + (+m[1]) : '');
        return label;
      }
      function text(el){ return el ? el.textContent : ''; }
      function rowKey(link, dt, dateText, title, category, summary){ return [link, dt, dateText, title, category, summary].join('\u0001'); }
      // Feed revision "YYYY-MM-DDTHH:MM:SSZ" -> ms, or NaN when missing/malformed.
      function revisionTime(v){ return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v) ? Date.parse(v) : NaN; }
      var shownRevision = revisionTime(list.getAttribute('data-feed-revision'));
      // What the visitor already sees, read from the pre-rendered lead and list.
      var shown = [].map.call(list.querySelectorAll('a.feed-link'), function (a) {
        var lead = a.closest ? a.closest('.lead-story') : null, scope = lead || a, time = scope.querySelector('time');
        return rowKey(a.getAttribute('href'), time ? time.getAttribute('datetime') : '', text(time),
          text(lead ? a : a.querySelector('.recent-title')),
          lead ? text(lead.querySelector('.lead-kicker')) : '', lead ? text(lead.querySelector('.lead-summary')) : '');
      }).join('\u0002');
      fetch(ENDPOINT)
        .then(function (r){ if(!r.ok) throw 0; return r.json(); })
        .then(function (data){
          var revision = data && data.revision;
          var jsonRevision = revisionTime(revision);
          // With rows on screen, only a demonstrably newer feed may replace them.
          // (With no rows, i.e. the no-feed fallback, any valid feed is an improvement.)
          if (shown && !(jsonRevision > shownRevision)) return;
          var items = ((data && data.items) || []).filter(function (it) {
            return it && typeof it.title === 'string' && it.title
              && typeof it.link === 'string' && it.link.indexOf(LINK_PREFIX) === 0;
          }).slice(0, SHOWN).map(function (it, index) {
            var dt = typeof it.date === 'string' ? it.date.slice(0, 10) : '';
            return {
              link: it.link, title: it.title, dt: dt,
              dateText: displayDate(dt, typeof it.dateLabel === 'string' ? it.dateLabel : '', index === 0),
              // Legacy JSON called every post "Investigation". Only display an
              // assigned section label; tags and editorial formats are separate.
              category: it.categorySource === 'section' && typeof it.category === 'string'
                ? it.category.trim().slice(0, 100) : '',
              summary: typeof it.summary === 'string' ? it.summary.trim().slice(0, 600) : ''
            };
          });
          if (!items.length) throw 0;
          // Section and summary are shown for the lead story only.
          var latest = items.map(function (it, index) {
            return rowKey(it.link, it.dt, it.dateText, it.title,
              index === 0 && it.category ? 'Category: ' + it.category : '', index === 0 ? it.summary : '');
          }).join('\u0002');
          if (latest === shown) { list.setAttribute('data-feed-revision', revision); return; } // Same rows: no DOM change.
          var rows = items.map(function (it, index){
            var anchor = '<a href="'+esc(it.link)+'" target="_blank" rel="noopener noreferrer" class="feed-link">';
            if (index === 0) {
              return '<article class="lead-story">'
                + (it.category ? '<p class="lead-kicker"><span class="sr-only">Category: </span>'+esc(it.category)+'</p>' : '')
                + '<h3 class="lead-title font-serif">'+anchor+esc(it.title)+'</a></h3>'
                + '<p class="lead-date"><time datetime="'+esc(it.dt)+'">'+esc(it.dateText)+'</time></p>'
                + (it.summary ? '<p class="lead-summary">'+esc(it.summary)+'</p>' : '')
                + '<p class="lead-cta" aria-hidden="true">Read the investigation &rarr;</p>'
                + '</article>';
            }
            return '<li>'+anchor
              + '<time class="recent-date" datetime="'+esc(it.dt)+'">'+esc(it.dateText)+'</time>'
              + '<span class="recent-title font-serif">'+esc(it.title)+'</span>'
              + '</a></li>';
          });
          rows = rows[0] + (rows.length > 1
            ? '<div class="recent"><h3 class="recent-label">More recent reporting</h3><ul class="recent-list">'+rows.slice(1).join('')+'</ul></div>'
            : '');
          list.innerHTML = rows;
          if (!isNaN(jsonRevision)) list.setAttribute('data-feed-revision', revision);
          if (statusEl) statusEl.textContent = 'Latest investigations updated.';
        })
        .catch(function (){ /* Keep the pre-rendered rows or fallback message. */ });
    })();
