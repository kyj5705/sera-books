/* 추억의 팝송 300선 웹앱 — 오프라인 캐시 (홈 화면에 추가 후에도 열림)
   같은 사이트 파일은 '네트워크 우선'으로 받아 늘 최신을 보여 주고,
   인터넷이 없을 때만 캐시로 대신합니다. */
var CACHE = 'popsong-v6-20261224kyobo';
var ASSETS = ['./', './index.html', './data.js', './manifest.webmanifest',
              './icon-192.png', './icon-512.png', './cover-vol4.jpg'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined);
      });
    })
  );
});
