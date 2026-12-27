/* A39: platform pointer survival on legacy SSR directory pages.
   A36 added a static pointer <p> outside the React root on disclosure/
   and faq/, but browser retest showed React hydration (#418 client
   re-render) discards it. This script (script-src 'self') re-inserts
   exactly one pointer if hydration removed it, and keeps watching so
   a later re-render cannot silently drop it again. No-op when the
   static pointer survives (id present). */
(function (root) {
  'use strict';
  var ID = 'platform-pointer';
  function build(doc, base) {
    var p = doc.createElement('p');
    p.id = ID;
    p.className = 'bg-bg px-4 py-3 text-center text-sm text-muted';
    function link(href, text) {
      var a = doc.createElement('a');
      a.className = 'text-gold';
      a.setAttribute('href', href);
      a.textContent = text;
      return a;
    }
    p.appendChild(doc.createTextNode('Part of '));
    p.appendChild(link(base, 'ApexVoidX'));
    p.appendChild(doc.createTextNode(
      ', a domain-independent intelligence platform ('));
    p.appendChild(link(base + 'intelligence/', 'Intelligence'));
    p.appendChild(doc.createTextNode('); crypto is '));
    p.appendChild(link(base + '#domains', 'one supported domain'));
    p.appendChild(doc.createTextNode(', not its identity.'));
    return p;
  }
  function ensure(doc, base) {
    if (!doc.body) return false;
    var existing = doc.querySelectorAll('#' + ID);
    if (existing.length === 1) return false;
    for (var i = 1; i < existing.length; i++) existing[i].remove();
    if (existing.length > 1) return true;
    doc.body.appendChild(build(doc, base));
    return true;
  }
  function start(doc, win) {
    var base = '../';
    var run = function () { ensure(doc, base); };
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', run);
    } else run();
    if (win && win.addEventListener) win.addEventListener('load', run);
    if (typeof MutationObserver !== 'undefined' && doc.body) {
      var pending = false;
      var observer = new MutationObserver(function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; run(); }, 50);
      });
      observer.observe(doc.body, { childList: true });
      return observer;
    }
    return null;
  }
  var api = { ID: ID, build: build, ensure: ensure, start: start };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) {
    root.ApexPlatformPointer = api;
    start(root.document, root);
  }
})(typeof window !== 'undefined' ? window : null);
