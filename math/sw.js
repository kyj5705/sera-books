/* 중학 수학 브릿지 학습 웹앱 — 오프라인 캐시 */
const CACHE = 'math-v1-20261213open-20261230notice-20270101iap1';
const SHELL = [
  './', './index.html', './data.js', './app.js', './sera-auth.js',
  './katex/katex.min.css', './katex/katex.min.js', './katex/auto-render.min.js',
  './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './icon-180.png', './og-cover.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;     // Firebase 등은 그대로 네트워크로

  // 문서는 네트워크 우선(새 배포를 빨리 반영), 실패하면 캐시
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }
  // 나머지는 캐시 우선 + 뒤에서 갱신
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
