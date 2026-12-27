/* ApexVoidX offline shell registration for the home page (A52).

   Registration only. Installing the service-worker app shell (sw.js)
   does NOT start native browsing, does NOT register periodic sync,
   and reads or writes no browsing state: browsing stays owner-enabled
   on the intelligence page, whose start path remains the only place
   periodic sync is registered. A home-only visitor therefore gets
   the offline shell without any browsing authorization being implied
   or exercised.

   CSP-safe by construction: external same-origin script (the home
   policy's script-src 'self'), registering a same-origin worker
   (worker-src 'self', already present on the home page). No inline
   script, no network call of its own, no message listener.

   "sw.js" resolves against the home document, so the worker scope
   is the site root directory the home page is served from (the
   /oddity-console/ subpath in production), matching the scope the
   intelligence page registers with ../sw.js. Registering the same
   script/scope from both pages is idempotent in the browser. */
(function () {
  "use strict";
  if (!("serviceWorker" in navigator)) return;
  try {
    var registration = navigator.serviceWorker.register("sw.js");
    if (registration && registration.catch)
      registration.catch(function () {
        /* Shell unavailable (e.g. worker blocked or missing): the
           home page itself must keep working exactly as before. */
      });
  } catch (e) {
    /* Synchronous registration failure is likewise non-fatal. */
  }
})();
