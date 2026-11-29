// Địa chỉ cũ đã chuyển sang https://mndcitta.github.io/clinic/
// Service worker này thay bản app cũ trong máy: xóa bản lưu, mở lại trang (-> trang chuyển địa chỉ) rồi tự gỡ.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then(cs => Promise.all(cs.map(c => c.navigate(c.url).catch(() => {}))))
    .then(() => self.registration.unregister()));
});
