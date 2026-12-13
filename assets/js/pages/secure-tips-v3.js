/* Page script for /secure-tips/ as it is now: the shared header, share
   controls with a status line, a back-to-top control, and two local copy
   buttons. HTML and JavaScript are cached separately, so this script has its
   own path; a page that asks for it always gets it.
   /assets/js/pages/secure-tips.js is the previous script, left unchanged at
   its old path for cached copies of the previous page. A later change that an
   earlier page could not run with gets a new file (secure-tips-v4.js), with
   this one left in place the same way.

   Source privacy. Secure Tips is deliberately free of analytics. This script
   makes no network request, stores nothing, and records nothing: no counter,
   no beacon, no cookies, no browser storage. It writes to the clipboard only
   when a reader presses a copy or share control, and never reads from it.
   The header wordmark is a plain link home; nothing here touches it.

   Back to top (this file, secure-tips-v3.js): the control is inert while hidden,
   starts correctly on a page that opens already scrolled, moves focus to the
   page title when activated, and scrolls straight to the top for readers who
   ask for reduced motion. /assets/js/pages/secure-tips-v2.js, which this file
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
    /* Share: the header's share controls call shareThisPage() through
       /assets/js/actions.js. Only the page's canonical public address is
       shared, never the address bar's, so no query string or fragment a
       reader arrived with is passed on. Native share sheet first, then the
       clipboard; the outcome is written to #share-status. If neither is
       available, the status line shows that same canonical address, selected,
       for the reader to copy by hand. It never points to the address bar. */
    const canonical = document.querySelector('link[rel="canonical"]');
    const SHARE_URL = (canonical && canonical.getAttribute('href')) || 'https://restoring-democracy.org/secure-tips/';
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
      link.className = 'tips-share-url';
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
      if (shareStatus.contains(event.target)) selectContents(shareStatus.querySelector('.tips-share-url'));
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
    /* Copy Username / Copy Email. Each button is hidden in the HTML and shown
       here, so a reader without this script sees the identifier alone, which
       is ordinary selectable text. A press copies exactly the text shown. If
       the browser will not copy, the text is selected for the reader to copy
       by hand. Nothing is read from the clipboard and nothing is recorded. */
    function selectContents(element) {
      const selection = window.getSelection && window.getSelection();
      if (!selection || !document.createRange) return false;
      const range = document.createRange();
      range.selectNodeContents(element);
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    }
    document.querySelectorAll('button[data-copy-target]').forEach(button => {
      const source = document.getElementById(button.getAttribute('data-copy-target'));
      const status = document.getElementById(button.getAttribute('data-copy-status'));
      const name = button.getAttribute('data-copy-name');
      if (!source) return;
      button.removeAttribute('hidden');
      button.addEventListener('click', async () => {
        const value = source.textContent.trim();
        try {
          await navigator.clipboard.writeText(value);
          announce(status, name + ' copied.');
        } catch (error) {
          announce(status, selectContents(source)
            ? 'Copying is not available here. The ' + name.toLowerCase() + ' is selected so you can copy it.'
            : 'Copying is not available here. Select the ' + name.toLowerCase() + ' to copy it.');
        }
      });
    });
