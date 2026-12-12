/* Page script for /team/ as it is now: the homepage header, with its share
   controls and wordmark. HTML and JavaScript are cached separately, so this
   script has its own path; a page that asks for it always gets it.
   /assets/js/pages/team.js is the previous script, left unchanged at its old
   path for cached copies of the previous page. A later change that an
   earlier page could not run with gets a new file (team-v3.js), with this
   one left in place the same way. */
    const nav = document.querySelector('.nav-bar');
    window.addEventListener('scroll', () => { nav.classList.toggle('scrolled', window.scrollY > 20); }, { passive: true });
    const toggle = document.getElementById('mobile-toggle');
    const menu = document.getElementById('mobile-menu');
    toggle.addEventListener('click', () => { const open = menu.classList.toggle('open'); toggle.setAttribute('aria-expanded', open); });
    menu.querySelectorAll('a').forEach(link => { link.addEventListener('click', () => { menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }); });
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
      const shareData = { title: document.title, text: "The editorial team of Restoring Democracy's Promise", url: window.location.href };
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
    /* Wordmark: the shutter is a button beside the home link, never inside it. */
    let clickCount = 0, timer;
    document.getElementById('main-logo').addEventListener('click', function(e) {
      e.preventDefault(); clickCount++; clearTimeout(timer);
      timer = setTimeout(() => { clickCount = 0; }, 1000);
      if (clickCount === 5) window.location.href = '/vault.html';
    });
