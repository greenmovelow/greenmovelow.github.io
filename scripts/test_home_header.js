// Regression tests for the homepage header controls.
//
// The header mark is one piece of artwork with two sibling controls:
//   - the shutter, <button id="main-logo">, which /assets/js/pages/home.js
//     turns into the five-activation shortcut to vault.html, and
//   - the "RDP" lettering, a native <a href="/"> that no script touches.
// These tests run the real home.js against the committed index.html and check:
//   1. The two controls are siblings, each with its own accessible name.
//   2. The shutter handler never cancels the lettering's home link.
//   3. Exactly the fifth quick activation opens the vault.
//   4. That unlock reports one GoatCounter event, "editors-vault-unlocked",
//      and the vault opens even when the counter is missing, blocked or throws.
//   5. A cached copy of the previous homepage (shutter image inside the link)
//      still works with this script.
//   6. The hamburger opens and closes the mobile menu.
//   7. The shortcut is the homepage's alone: no other page of the site loads
//      a script that opens the vault, so every other header logo is a plain
//      link home.
//
// The counter is always a mock: nothing here loads count.js or makes a
// network request, so running the tests never adds to the real tally.
//
// Run: npm run test:home
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const homeJs = fs.readFileSync(path.join(root, 'assets', 'js', 'pages', 'home.js'), 'utf8');

const HOME_NAME = "Restoring Democracy's Promise home";
const EVENT = { path: 'editors-vault-unlocked', title: 'editors-vault-unlocked', event: true };

// The header of the homepage as it was before the wordmark: the shutter image
// sits inside the home link, next to the "RDP" text.
const PREVIOUS_PAGE = `<!DOCTYPE html><html><body>
  <nav class="nav-bar"><a href="/"><img id="main-logo" alt="${HOME_NAME}"><span>RDP</span></a>
  <button id="mobile-toggle" aria-expanded="false"></button>
  <div id="mobile-menu"><a href="/about/">About</a></div></nav></body></html>`;

// Runs home.js in a page. `counter` is what window.goatcounter is: a mock, or
// undefined for a blocked or not-yet-loaded count.js.
function load({ page = html, counter } = {}) {
  const { document, Event } = parseHTML(page);
  const timers = [];
  const calls = [];
  const location = { href: '/' };
  const window = { addEventListener() {}, scrollY: 0, location };
  // Copied into this realm so deepEqual can compare it with a plain object.
  if (counter === 'mock') window.goatcounter = { count: vars => { calls.push({ ...vars }); } };
  else if (counter !== undefined) window.goatcounter = counter;
  vm.runInNewContext(homeJs, {
    window, document, navigator: {},
    setTimeout: fn => timers.push(fn), clearTimeout() {},
  });
  const click = (el, init = {}) => {
    const ev = new Event('click', { bubbles: true, cancelable: true });
    Object.assign(ev, init);
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  return {
    document, location, calls, click,
    shutter: document.getElementById('main-logo'),
    link: document.querySelector('nav a[href="/"]'),
    activate(n) { for (let i = 0; i < n; i++) click(document.getElementById('main-logo')); },
    // The one-second pause that ends a run of activations.
    pause() { timers.splice(0).forEach(fn => fn()); },
  };
}

const tests = {
  'the shutter is a button and the lettering a sibling home link'() {
    const { document, shutter, link } = load();
    assert.equal(document.querySelectorAll('#main-logo').length, 1);
    assert.equal(shutter.tagName, 'BUTTON');
    assert.equal(shutter.getAttribute('type'), 'button');
    assert.equal(link.tagName, 'A');
    assert.equal(link.getAttribute('href'), '/');
    assert.equal(shutter.parentNode, link.parentNode, 'the two controls must be siblings');
    assert.equal(shutter.nextElementSibling, link, 'shutter first, lettering right after it');
    assert.ok(!shutter.contains(link) && !link.contains(shutter), 'neither control may contain the other');
  },

  'each control has one accessible name of its own'() {
    const { shutter, link } = load();
    const linkImgs = link.querySelectorAll('img');
    assert.equal(linkImgs.length, 1);
    assert.equal(linkImgs[0].getAttribute('alt'), HOME_NAME);
    assert.equal(link.getAttribute('aria-label'), null, 'the name comes from the image alone');
    assert.equal(link.textContent.trim(), '');
    assert.ok((shutter.getAttribute('aria-label') || '').trim(), 'the button needs a name');
    assert.notEqual(shutter.getAttribute('aria-label'), HOME_NAME, 'only the link is called home');
    assert.equal(shutter.querySelector('img').getAttribute('alt'), '', 'the button image is named by the button');
  },

  'both controls draw the same artwork at the same intrinsic size'() {
    const { shutter, link } = load();
    const describe = el => ({
      srcset: el.querySelector('source').getAttribute('srcset'),
      src: el.querySelector('img').getAttribute('src'),
      width: el.querySelector('img').getAttribute('width'),
      height: el.querySelector('img').getAttribute('height'),
    });
    assert.deepEqual(describe(shutter), describe(link));
    assert.equal(describe(link).width, '240');
    assert.equal(describe(link).height, '80');
  },

  'the shutter handler never cancels the lettering home link'() {
    const t = load({ counter: 'mock' });
    assert.equal(t.click(t.link), false, 'keyboard or pointer activation of the link');
    assert.equal(t.click(t.link.querySelector('img')), false, 'a tap on the letters');
    assert.equal(t.click(t.link, { ctrlKey: true }), false, 'Ctrl-click');
    assert.equal(t.click(t.link, { metaKey: true }), false, 'Cmd-click');
    // Not even in the middle of a run of shutter activations.
    t.activate(4);
    assert.equal(t.click(t.link.querySelector('img')), false);
    assert.equal(t.location.href, '/', 'the script leaves the link to the browser');
    assert.equal(t.calls.length, 0);
  },

  'home link activations do not count toward the shortcut'() {
    const t = load({ counter: 'mock' });
    for (let i = 0; i < 8; i++) t.click(t.link.querySelector('img'));
    assert.equal(t.location.href, '/');
    assert.equal(t.calls.length, 0);
  },

  'the fifth quick shutter activation opens the vault and reports one event'() {
    const t = load({ counter: 'mock' });
    t.activate(4);
    assert.equal(t.location.href, '/', 'four is not enough');
    assert.equal(t.calls.length, 0, 'nothing is reported before the unlock');
    t.activate(1);
    assert.equal(t.location.href, 'vault.html');
    assert.deepEqual(t.calls, [EVENT]);
  },

  'extra activations in the same run report nothing more'() {
    const t = load({ counter: 'mock' });
    t.activate(7);
    assert.deepEqual(t.calls, [EVENT]);
  },

  'activations spread over more than a second never unlock or report'() {
    const t = load({ counter: 'mock' });
    for (let i = 0; i < 3; i++) { t.activate(4); t.pause(); }
    assert.equal(t.location.href, '/');
    assert.equal(t.calls.length, 0);
  },

  'the vault opens when the counter is blocked or not loaded'() {
    const t = load();
    t.activate(5);
    assert.equal(t.location.href, 'vault.html');
  },

  'the vault opens when the counter is unusable or throws'() {
    for (const counter of [{}, { count: 'nope' }, { count() { throw new Error('blocked'); } }]) {
      const t = load({ counter });
      t.activate(5);
      assert.equal(t.location.href, 'vault.html');
    }
  },

  'a cached copy of the previous homepage still works with this script'() {
    const t = load({ page: PREVIOUS_PAGE, counter: 'mock' });
    assert.equal(t.click(t.shutter), true, 'there the shutter sits inside the link, so its click is cancelled');
    assert.equal(t.click(t.link.querySelector('span')), false, 'and the RDP text still navigates');
    t.pause();
    t.activate(5);
    assert.equal(t.location.href, 'vault.html');
    assert.deepEqual(t.calls, [EVENT]);
  },

  'the hamburger opens and closes the mobile menu'() {
    const t = load();
    const toggle = t.document.getElementById('mobile-toggle');
    const menu = t.document.getElementById('mobile-menu');
    assert.ok(!menu.classList.contains('open'));
    t.click(toggle);
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    t.click(toggle);
    assert.ok(!menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  },

  'the shortcut is on the homepage only: no other page loads a script that opens the vault'() {
    const pages = [];
    (function walk(dir) {
      for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const rel = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(rel);
        else if (entry.name.endsWith('.html') && rel !== 'index.html') pages.push(rel);
      }
    })('');
    assert.ok(pages.length >= 40, `expected to find the site's pages, found ${pages.length}`);
    let scripts = 0;
    for (const page of pages) {
      const source = fs.readFileSync(path.join(root, page), 'utf8');
      const srcs = [...source.matchAll(/<script\b[^>]*\bsrc="(\/assets\/js\/[^"?#]+)"/g)].map(m => m[1]);
      for (const src of srcs) {
        scripts++;
        assert.doesNotMatch(fs.readFileSync(path.join(root, src), 'utf8'), /vault\.html/,
          `${page} loads ${src}, which opens the vault; the shortcut belongs to the homepage only`);
      }
      assert.equal(parseHTML(source).document.querySelectorAll('button#main-logo').length, 0,
        `${page} has a shutter button; its logo should be a plain link home`);
    }
    assert.ok(scripts >= 20, `expected to check the pages' scripts, checked ${scripts}`);
    assert.match(homeJs, /vault\.html/);
  },

  'the homepage loads the counter once, from the existing snippet'() {
    const tags = [...html.matchAll(/<script\b[^>]*>/gi)].map(m => m[0]);
    const counters = tags.filter(tag => /goatcounter|gc\.zgo\.at/i.test(tag));
    assert.equal(counters.length, 1);
    assert.match(counters[0], /data-goatcounter="https:\/\/restoring-democracy\.goatcounter\.com\/count"/);
    assert.match(counters[0], /src="https:\/\/gc\.zgo\.at\/count\.js"/);
    assert.equal((homeJs.match(/goatcounter\.count\(/g) || []).length, 1, 'home.js reports one event, in one place');
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok - ${name}`); }
  catch (err) { failed++; console.error(`not ok - ${name}\n${err.stack}`); }
}
if (failed) { console.error(`${failed} failed`); process.exit(1); }
