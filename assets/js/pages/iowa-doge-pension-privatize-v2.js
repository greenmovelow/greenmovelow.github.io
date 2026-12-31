/* Page script for /iowa-doge-pension-privatize/ as it is now: the exhibit
   carries the publication's standard header and shared footer. HTML and
   JavaScript are cached separately, so each page generation has its own
   script path. /assets/js/pages/iowa-doge-pension-privatize.js (the page with
   the exhibit's own header and footer) is left unchanged at its path for
   cached copies of that page; scripts/test_pension_exhibit.js pins it. A
   later change that this page could not run with gets
   iowa-doge-pension-privatize-v3.js.

   This file runs the header (scroll shadow, mobile menu), the share controls
   (through /assets/js/actions.js), the exhibit bar's current-section marker,
   the two charts, the market-share slider and the similarity bars. The
   chart data and options are the previous script's, unchanged. */
(function () {
  'use strict';

  /* ── Header ── */
  const nav = document.querySelector('.nav-bar');
  window.addEventListener('scroll', () => { nav.classList.toggle('scrolled', window.scrollY > 20); }, { passive: true });
  const toggle = document.getElementById('mobile-toggle');
  const menu = document.getElementById('mobile-menu');
  toggle.addEventListener('click', () => { const open = menu.classList.toggle('open'); toggle.setAttribute('aria-expanded', open); });
  menu.querySelectorAll('a').forEach(link => { link.addEventListener('click', () => { menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }); });

  /* ── Share: native share sheet first, then the clipboard; the outcome is
     written to #share-status, a polite live region. ── */
  const shareStatus = document.getElementById('share-status');
  let shareStatusTimer;
  function announceShare(message) {
    if (!shareStatus) return;
    shareStatus.textContent = message;
    clearTimeout(shareStatusTimer);
    shareStatusTimer = setTimeout(() => { shareStatus.textContent = ''; }, 5000);
  }
  window.shareThisPage = async function shareThisPage() {
    const shareData = { title: document.title, text: 'Interactive Investigation: The Iowa Pension Proposal', url: window.location.href };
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
  };

  /* ── Similarity bars: they fill once, when The Blueprint comes into view. ── */
  function animateProgressBars() {
    const structuralBar = document.getElementById('structuralBar');
    const textualBar = document.getElementById('textualBar');
    if (structuralBar.style.width !== '51.4%') {
      structuralBar.style.width = '51.4%';
      textualBar.style.width = '4.0%';
    }
  }

  /* ── Exhibit bar: mark the section being read, and fill the similarity
     bars once The Blueprint comes into view. A section is current once its
     top has passed under the header and the bar, so tall sections on narrow
     screens count too; the closing source section clears the marker. The
     links are plain anchors, so they work without this. ── */
  const barLinks = [...document.querySelectorAll('.exhibit-nav-link')];
  const tracked = [...barLinks.map(link => link.getAttribute('href').slice(1)), 'source']
    .map(id => document.getElementById(id)).filter(Boolean);
  const blueprint = document.getElementById('blueprint');
  const topOf = el => (typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect().top : 0);
  let pending = false;
  function syncExhibitBar() {
    pending = false;
    const line = 140;
    let current = null;
    for (const section of tracked) if (topOf(section) <= line) current = section.id;
    barLinks.forEach(link => {
      const on = link.getAttribute('href') === `#${current}`;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    if (blueprint && topOf(blueprint) < (window.innerHeight || 0) * 0.75 + 1) animateProgressBars();
  }
  window.addEventListener('scroll', () => {
    if (pending) return;
    pending = true;
    (window.requestAnimationFrame || setTimeout)(syncExhibitBar);
  }, { passive: true });
  window.addEventListener('resize', syncExhibitBar, { passive: true });
  syncExhibitBar();

  /* ── Charts and the market-share slider ── */
  const financialData = {
    labels: ['Total 10-Year Fee Market', "Principal's Share"],
    totalMarket: 143,
    shares: [20, 30, 45]
  };
  const compositionData = {
    labels: ['Business Sector Representatives', 'Public Sector / Employee Representatives'],
    data: [80, 0]
  };
  let financialChart;

  const marketShareSlider = document.getElementById('marketShareSlider');
  const principalGainEl = document.getElementById('principalGain');

  function updateFinancials(shareIndex) {
    const sharePercent = financialData.shares[shareIndex];
    const principalGain = (financialData.totalMarket * (sharePercent / 100)).toFixed(1);
    principalGainEl.textContent = `$${principalGain} Million`;
    if (financialChart) {
      financialChart.data.datasets[0].data = [financialData.totalMarket, principalGain];
      financialChart.update();
    }
  }

  function createFinancialsChart() {
    const ctx = document.getElementById('financialsChart').getContext('2d');
    financialChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: financialData.labels,
        datasets: [{
          label: 'Projected Gain (in Millions)',
          data: [financialData.totalMarket, (financialData.totalMarket * (financialData.shares[1] / 100))],
          backgroundColor: ['rgba(100, 116, 139, 0.6)', 'rgba(217, 119, 6, 0.6)'],
          borderColor: ['rgb(100, 116, 139)', 'rgb(217, 119, 6)'],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `$${context.raw.toFixed(1)} Million` } }
        },
        scales: { x: { beginAtZero: true, title: { display: true, text: 'Amount in Millions ($)' } } }
      }
    });
  }

  function createCompositionChart() {
    const ctx = document.getElementById('compositionChart').getContext('2d');
    new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: compositionData.labels,
        datasets: [{
          label: 'Task Force Composition',
          data: compositionData.data,
          backgroundColor: ['rgba(217, 119, 6, 0.6)', 'rgba(203, 213, 225, 0.6)'],
          borderColor: ['rgb(217, 119, 6)', 'rgb(203, 213, 225)'],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: { callbacks: { label: (context) => `${context.label}: ${context.raw}%` } }
        }
      }
    });
  }

  marketShareSlider.addEventListener('input', (e) => {
    updateFinancials(parseInt(e.target.value, 10));
  });

  if (typeof window.Chart === 'function') {
    createFinancialsChart();
    createCompositionChart();
  }
  updateFinancials(1);
})();
