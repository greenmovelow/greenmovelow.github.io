/* Page script for /analytics/ as it is now: the shared header with its share
   controls, a status line for sharing, and a back-to-top control. HTML and
   JavaScript are cached separately, so this script has its own path; a page
   that asks for it always gets it. /assets/js/pages/analytics.js is the
   previous script, left unchanged at its old path for cached copies of the
   previous page. A later change that an earlier page could not run with gets
   a new file (analytics-v4.js), with this one left in place the same way.
   The header wordmark is a plain link home; nothing here touches it.

   Back to top (this file, analytics-v3.js): the control is inert while hidden,
   starts correctly on a page that opens already scrolled, moves focus to the
   page title when activated, and scrolls straight to the top for readers who
   ask for reduced motion. /assets/js/pages/analytics-v2.js, which this file
   replaces, is left unchanged at its path for cached copies of the previous page.
   */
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
      if (event.key === 'Escape' && menu.classList.contains('open')) {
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
    /* Share: the header's share controls call shareThisPage() through
       /assets/js/actions.js. Native share sheet first, then the clipboard;
       the outcome is written to #share-status, a polite live region. */
    const shareStatus = document.getElementById('share-status');
    let shareStatusTimer;
    function announceShare(message) {
      if (!shareStatus) return;
      shareStatus.textContent = message;
      clearTimeout(shareStatusTimer);
      shareStatusTimer = setTimeout(() => { shareStatus.textContent = ''; }, 5000);
    }
    async function shareThisPage() {
      const shareData = { title: document.title, text: "RDP Analytics, the research and methods division of Restoring Democracy's Promise", url: window.location.href };
      if (navigator.share) {
        try { await navigator.share(shareData); announceShare('Shared successfully.'); return; }
        catch (error) { if (error && error.name === 'AbortError') return; }
      }
      try {
        await navigator.clipboard.writeText(window.location.href);
        announceShare('Link copied to clipboard.');
      } catch (error) {
        announceShare('Unable to share right now. You can copy the URL from your browser bar.');
      }
    }
