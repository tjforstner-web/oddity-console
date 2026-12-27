/* A42: head-link guard on legacy SSR directory pages.
   A41 pinned three known-broken head literals in the compiled index
   bundle (root-relative favicon plus two grok-prefixed links) and left
   hydration re-injection unverified. A42 browser retest confirmed it:
   React hydration (error 418 client re-render) replaces the served
   base-absolute favicon with all three bad literals on every legacy
   SSR route, and they persist across client-side navigation. The
   bundle is compiled output and is never hand-edited (work rule 6),
   so this source script (script-src self, loaded in head before the
   async module bundle can hydrate) repairs the head instead: the bad
   icon is rewritten to the base-absolute favicon, the grok-prefixed
   manifest and apple-touch links are removed (the served pages carry
   neither, and manifest-src none already blocks the manifest), and
   exactly one good icon is kept. A MutationObserver re-runs the
   repair if hydration or a later route change re-injects them.
   No-op when the head is already correct. */
(function (root) {
  'use strict';
  var GOOD_ICON = '/oddity-console/favicon.svg';
  var BAD_ICON = '/favicon.svg';
  var BAD_LINKS = ['/__grok/manifest.webmanifest', '/__grok/icon-180.png'];
  function isIcon(link) {
    var rel = (link.getAttribute('rel') || '').toLowerCase().split(/\s+/);
    return rel.indexOf('icon') !== -1;
  }
  function ensure(doc) {
    if (!doc.head) return false;
    var changed = false;
    var icons = [];
    var links = doc.head.querySelectorAll('link[href]');
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute('href');
      if (BAD_LINKS.indexOf(href) !== -1) {
        links[i].remove();
        changed = true;
      } else if (isIcon(links[i])) {
        icons.push(links[i]);
      }
    }
    if (icons.length === 0) {
      var created = doc.createElement('link');
      created.setAttribute('rel', 'icon');
      created.setAttribute('type', 'image/svg+xml');
      created.setAttribute('href', GOOD_ICON);
      doc.head.appendChild(created);
      changed = true;
    } else {
      if (icons[0].getAttribute('href') !== GOOD_ICON) {
        icons[0].setAttribute('href', GOOD_ICON);
        changed = true;
      }
      for (var j = 1; j < icons.length; j++) {
        icons[j].remove();
        changed = true;
      }
    }
    return changed;
  }
  function start(doc, win) {
    var run = function () { ensure(doc); };
    run();
    if (doc.addEventListener) doc.addEventListener('DOMContentLoaded', run);
    if (win && win.addEventListener) win.addEventListener('load', run);
    if (typeof MutationObserver !== 'undefined' && doc.documentElement) {
      // Synchronous repair in the observer microtask, before the next
      // render; ensure is idempotent so our own mutations terminate.
      var observer = new MutationObserver(run);
      observer.observe(doc.documentElement, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ['href', 'rel'],
      });
      return observer;
    }
    return null;
  }
  var api = {
    GOOD_ICON: GOOD_ICON, BAD_ICON: BAD_ICON, BAD_LINKS: BAD_LINKS,
    ensure: ensure, start: start,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) {
    root.ApexHeadLinkGuard = api;
    start(root.document, root);
  }
})(typeof window !== 'undefined' ? window : null);
