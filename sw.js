/* ApexVoidX service worker: no cache; periodic-sync messaging to open clients only. Background browsing
   is best-effort (periodic sync where supported, owner-enabled in app);
   closed-browser browsing is NOT guaranteed. */
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener("periodicsync", function (e) {
  if (e.tag === "apexvoidx-native-browsing") {
    e.waitUntil(self.clients.matchAll().then(function (cs) {
      cs.forEach(function (c) { c.postMessage({ type: "apexvoidx-native-browsing-tick" }); });
    }));
  }
});
