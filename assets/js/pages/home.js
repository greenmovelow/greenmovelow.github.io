/* Moved from /index.html (inline script 1) so the site CSP can omit 'unsafe-inline'. */
    async function shareThisPage() {
      const shareData = { title: document.title, url: window.location.href };
      if (navigator.share) {
        try { await navigator.share(shareData); return; }
        catch (e) { if (e.name === 'AbortError') return; }
      }
      if (navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(window.location.href); return; }
        catch (e) {}
      }
      window.prompt('Copy this link:', window.location.href);
    }

    const nav = document.querySelector('.nav-bar');
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 20);
    }, { passive: true });

    const toggle = document.getElementById('mobile-toggle');
    const menu   = document.getElementById('mobile-menu');
    toggle.addEventListener('click', () => {
      const open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open);
    });
    menu.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });




    // Header shutter: five quick activations open the Editor's Vault.
    // #main-logo is a <button> beside the home link. Cached copies of the
    // previous homepage still have it as an image inside that link, so the
    // click is cancelled either way; the lettering's link is a separate
    // element that this handler never sees.
    //
    // A successful unlock is reported once, as the GoatCounter event
    // "editors-vault-unlocked", through the counter this page already loads
    // (same guarded helper as the standing-query exhibit). The vault opens
    // right after, whether or not the counter is loaded, blocked or throws.
    function reportVaultUnlock() {
      try {
        if (window.goatcounter && typeof window.goatcounter.count === 'function') {
          window.goatcounter.count({ path: 'editors-vault-unlocked', title: 'editors-vault-unlocked', event: true });
        }
      } catch (e) { /* analytics must fail harmlessly */ }
    }

    let clickCount = 0, clickTimer;
    document.getElementById('main-logo').addEventListener('click', function(e) {
      e.preventDefault();
      clickCount++;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { clickCount = 0; }, 1000);
      // Only the fifth activation of a run unlocks: a sixth or seventh in the
      // same second neither reports nor navigates again.
      if (clickCount === 5) {
        reportVaultUnlock();
        window.location.href = 'vault.html';
      }
    });
