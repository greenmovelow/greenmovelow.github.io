/* Page script for /analytics/ as it is now: the shared header with its share
   controls, a status line for sharing, and a back-to-top control. HTML and
   JavaScript are cached separately, so this script has its own path; a page
   that asks for it always gets it. /assets/js/pages/analytics.js is the
   previous script, left unchanged at its old path for cached copies of the
   previous page. A later change that an earlier page could not run with gets
   a new file (analytics-v3.js), with this one left in place the same way.
   The header wordmark is a plain link home; nothing here touches it. */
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
    const btt = document.getElementById('back-to-top');
    window.addEventListener('scroll', () => { btt.classList.toggle('show', window.scrollY > 600); }, { passive: true });
    btt.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); });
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
