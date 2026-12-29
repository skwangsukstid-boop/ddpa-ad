/* เก็บตัวแอปไว้ใช้ออฟไลน์ เปลี่ยนเลขรุ่นทุกครั้งที่แก้ไฟล์ ไม่แตะคำขอไป Google และไม่เก็บข้อมูลผู้ป่วย */
const V = 'ddpa-ad-13', F = ['./', 'index.html', 'engine.js', 'config.js', 'merge.js', 'vault.js', 'sync.js', 'app.js', 'photos.js', 'device.js', 'report.js', 'manifest.webmanifest', 'fonts/anuphan-thai-wght-normal.woff2', 'fonts/anuphan-latin-wght-normal.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ddpa-ad-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
