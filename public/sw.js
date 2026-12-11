// Service worker بسيط: يخلي اللوحة تنزل كتطبيق. ما نخزنوش البيانات (لازم تكون ديما جديدة)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() =>
    new Response('<meta charset="utf-8"><body dir="rtl" style="font-family:sans-serif;text-align:center;padding:60px">ما كاينش أنترنت 📶 — عاود جرّب</body>',
      { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
