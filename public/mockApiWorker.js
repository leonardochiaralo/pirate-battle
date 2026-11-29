// Registered before MSW's own listener: anything outside /api skips the mock worker, so game
// assets load straight from the network and leave no per-request state behind in the page.
addEventListener('fetch', (event) => {
  if (!new URL(event.request.url).pathname.startsWith('/api/')) event.stopImmediatePropagation();
});

importScripts('/mockServiceWorker.js');
