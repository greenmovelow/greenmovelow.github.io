/* Page script for /contribute/ (Contribute & Collaborate). The header
   wordmark is one link to the homepage, so this script has nothing to do with
   it: the five-activation shortcut belongs to the homepage alone. HTML and
   JavaScript are cached separately, so a later change that this page's markup
   could not run with gets a new file (contribute-v2.js) and this one stays,
   unchanged, for cached copies of the page.

   The script handles the mobile menu, the back-to-top control (the shared
   block, identical to Key Investigations) and the header share controls. It
   makes no network request and stores nothing.
   */
    const nav = document.querySelector('.nav-bar');
    window.addEventListener('scroll', () => { nav.classList.toggle('scrolled', window.scrollY > 20); }, { passive: true });
    const toggle = document.getElementById('mobile-toggle');
    const menu = document.getElementById('mobile-menu');
    toggle.addEventListener('click', () => { const open = menu.classList.toggle('open'); toggle.setAttribute('aria-expanded', open); });
    menu.querySelectorAll('a').forEach(link => { link.addEventListener('click', () => { menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }); });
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
      const shareData = { title: document.title, text: "Contribute to and collaborate with Restoring Democracy's Promise", url: window.location.href };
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
