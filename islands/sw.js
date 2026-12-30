/* 대한민국 섬노래 120 웹앱 — 오프라인 캐시 (홈 화면에 추가 후에도 열림)
   2026-12-30: 헤더 설명(head-note) 제거·상단 여백 정리, 권역 배지 3×2(모바일)/6×1(데스크톱) 그리드 정렬, 검색어 안내 문구 다듬기(v7).
   상세 시트 대표 사진(img/NNN.jpg)·섬 자체 미니 지도(Leaflet)는 v6 기능.
   사진 120장은 첫 화면을 무겁게 하지 않도록 미리 캐시(precache)하지 않고, 볼 때 런타임 캐시로만 담습니다. 지도 타일은 외부 요청이라 건드리지 않습니다. */
var CACHE = 'islands-v7-20261230ui';
var ASSETS = [
  './', './index.html', './data.js', './manifest.webmanifest',
  './vendor/leaflet/leaflet.js', './vendor/leaflet/leaflet.css',
  './vendor/leaflet/images/layers.png', './vendor/leaflet/images/layers-2x.png',
  './vendor/leaflet/images/marker-icon.png', './vendor/leaflet/images/marker-icon-2x.png',
  './vendor/leaflet/images/marker-shadow.png',
  './icon-192.png', './icon-512.png'
];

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
  if (url.origin !== location.origin) return; // 지도 타일 등 외부 요청은 건드리지 않음

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
