/* ============================================================
   전국 파크골프 지도 — 지도 웹앱 (app.js)
   - 데이터: ./data/parkgolf_all.json — 지자체·시설관리공단 공식 안내 기준 공공데이터 494곳
       · 명품 120선은 featured:true 로 표시
       · 좌표 167곳만 지도 핀 표시, 그중 동·리 중심 근사 102곳은 '대략 위치'로 구분
       · 좌표 없는 327곳은 목록·검색·카카오맵 검색 링크로 안내
   - 지도: Leaflet + OpenStreetMap 타일(실패 시 CARTO 대체 타일) — API 키 없음
   - 마커: 클러스터 없이 좌표 있는 구장을 번호 핀으로 직접 표시(명품 = 진한 핀, 일반 = 작은 핀, 근사 = 흐린 핀)
   - 저장: localStorage만 사용(방문 도장·방문일·타수·메모·글씨 크기)
   - 딥링크: #001 ~ #N, #parkgolf-001 호환
   ============================================================ */
(function () {
  'use strict';

  var DATA_URL = './data/parkgolf_all.json';
  var VISITS_KEY = 'parkgolf494_visits_v2'; // 2026-12-30 데이터 교체로 구장 식별자가 바뀌어 이전 도장 기록과 분리
  var SCALE_KEY = 'parkgolf100_scale_v1';
  var PAGE_SIZE = 60;
  var BASE_TITLE = '전국 파크골프 지도 — 세라북스';

  var REGION_ORDER = ['수도권', '강원권', '충청권', '경상권', '전라권', '제주권'];
  var REGION_SHORT = { '수도권': '수도권', '강원권': '강원', '충청권': '충청', '경상권': '경상', '전라권': '전라', '제주권': '제주' };
  var REGION_COLORS = {
    '수도권': '#1B5E3C',
    '강원권': '#1565C0',
    '충청권': '#B45309',
    '경상권': '#B3261E',
    '전라권': '#6A3FA0',
    '제주권': '#00707A'
  };

  // outsider_access 값 → 화면 표기
  var ACCESS = {
    '가능': { short: '외지인 가능', long: '외지인 이용 가능', cls: 'ok' },
    '불가·제한': { short: '외지인 불가·제한', long: '외지인 이용 불가·제한', cls: 'no' },
    '미확인': { short: '외지인 미확인', long: '외지인 이용 미확인', cls: 'check' }
  };

  var state = {
    all: [],
    byId: new Map(),
    filtered: [],
    mode: 'all',           // 'all'(전체 494곳) | 'featured'(명품 120선)
    region: '전체',
    q: '',
    outsiderOnly: false,
    holes36: false,
    visitedOnly: false,
    sort: 'id',            // 'id' | 'distance'
    userPos: null,
    distances: null,
    selectedId: null,
    listLimit: PAGE_SIZE
  };

  var visits = {};         // { '011': { visited, date, score, memo } }

  var map = null;
  var markerGroup = null;
  var markerById = new Map();
  var meMarker = null;
  var tileState = { cur: 'osm', osmErr: 0, osmOk: 0, cartoErr: 0, cartoOk: 0, done: false };
  var osmLayer = null, cartoLayer = null;

  // DOM shortcuts (init에서 채움)
  var $ = function (id) { return document.getElementById(id); };
  var qEl, qClear, regionTabs, modeToggle, modeAllN, modeFeatN, h1Count, btnOutsider, btnHoles, btnVisited, btnGeo, btnReset, geoNote;
  var listEl, listCount, progN, progTotal, progFill, progBar, sheet, sheetBody, sheetClose, backdrop, toastEl, mapBanner, mapLegend;
  var toastTimer = null, saveStateTimer = null;

  /* ---------------- 유틸 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad3(n) { return String(n).padStart(3, '0'); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function haversine(lat1, lng1, lat2, lng2) {
    var R = 6371.0088;
    var toRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * toRad, dLng = (lng2 - lng1) * toRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function fmtDist(km) {
    if (km < 1) return Math.round(km * 1000) + 'm';
    if (km < 10) return km.toFixed(1) + 'km';
    return Math.round(km) + 'km';
  }
  function accessOf(it) {
    return ACCESS[it.outsider_access] || { short: it.outsider_access, long: it.outsider_access, cls: 'check' };
  }
  function regionColor(r) { return REGION_COLORS[r] || '#1B5E3C'; }
  function hasCoord(it) { return it && it.lat != null && it.lng != null && !isNaN(it.lat) && !isNaN(it.lng); }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  /* ---------------- 저장(localStorage) ---------------- */
  function loadVisits() {
    try {
      var raw = localStorage.getItem(VISITS_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      visits = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
    } catch (e) { visits = {}; }
  }
  function saveVisits() {
    try { localStorage.setItem(VISITS_KEY, JSON.stringify(visits)); return true; }
    catch (e) { toast('저장 공간을 쓸 수 없어 기록이 저장되지 않았습니다. (브라우저 개인정보 보호 설정 확인)'); return false; }
  }
  function getRecord(id) {
    var r = visits[id];
    if (!r || typeof r !== 'object') return null;
    return { visited: !!r.visited, date: r.date || '', score: r.score == null ? '' : String(r.score), memo: r.memo || '' };
  }
  function ensureRecord(id) {
    var r = getRecord(id) || { visited: false, date: '', score: '', memo: '' };
    visits[id] = r;
    return r;
  }
  function isVisited(id) { var r = visits[id]; return !!(r && r.visited); }
  function visitedCount() {
    var n = 0;
    for (var k in visits) if (Object.prototype.hasOwnProperty.call(visits, k) && visits[k] && visits[k].visited && (!state.byId.size || state.byId.has(k))) n++;
    return n;
  }

  /* ---------------- 글씨 크기 ---------------- */
  function applyScale(s) {
    s = Math.max(1, Math.min(3, Number(s) || 1));
    document.documentElement.setAttribute('data-scale', String(s));
    try { localStorage.setItem(SCALE_KEY, String(s)); } catch (e) {}
    var dn = $('scale-down'), up = $('scale-up');
    if (dn) dn.disabled = s <= 1;
    if (up) up.disabled = s >= 3;
    if (map) setTimeout(function () { map.invalidateSize(); }, 60);
  }
  function loadScale() {
    var s = 1;
    try { s = parseInt(localStorage.getItem(SCALE_KEY) || '1', 10) || 1; } catch (e) {}
    applyScale(s);
  }

  /* ---------------- 모드 · 필터 · 정렬 ---------------- */
  function baseItems() {
    return state.mode === 'featured' ? state.all.filter(function (it) { return it.featured; }) : state.all;
  }
  function anyFilterActive() {
    return state.region !== '전체' || !!state.q.trim() || state.outsiderOnly || state.holes36 || state.visitedOnly;
  }
  function getFiltered() {
    var tokens = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var base = baseItems();
    var arr = base.filter(function (it) {
      if (state.region !== '전체' && it.region !== state.region) return false;
      if (state.outsiderOnly && it.outsider_access !== '가능') return false;
      if (state.holes36 && !(Number(it.holes) >= 36)) return false;
      if (state.visitedOnly && !isVisited(it.id)) return false;
      if (tokens.length) {
        var hay = [it.name, it.alias, it.region, it.sido, it.sigungu, it.address, it.operator].join(' ').toLowerCase();
        for (var i = 0; i < tokens.length; i++) if (hay.indexOf(tokens[i]) === -1) return false;
      }
      return true;
    });
    if (state.sort === 'distance' && state.distances) {
      arr.sort(function (a, b) {
        var da = state.distances.has(a.id) ? state.distances.get(a.id) : Infinity;
        var db = state.distances.has(b.id) ? state.distances.get(b.id) : Infinity;
        return da - db || a.id.localeCompare(b.id);
      });
    } else {
      arr.sort(function (a, b) { return a.id.localeCompare(b.id); });
    }
    return arr;
  }

  function applyFilters(opts) {
    opts = opts || {};
    if (!opts.keepLimit) state.listLimit = PAGE_SIZE;
    state.filtered = getFiltered();
    renderList(state.filtered);
    renderMarkers(state.filtered);
    updateControls();
    updateProgress();
    if (opts.fit) fitToItems(state.filtered);
  }

  function fitToItems(items) {
    if (!map || !items.length) return;
    var pts = items.filter(hasCoord);
    if (!pts.length) return;
    if (pts.length === 1) {
      map.setView([pts[0].lat, pts[0].lng], 12, { animate: true });
      return;
    }
    var b = L.latLngBounds(pts.map(function (it) { return [it.lat, it.lng]; }));
    map.fitBounds(b, { padding: [34, 34], maxZoom: 10, animate: true });
  }

  /* ---------------- 렌더: 모드 · 권역 탭 · 범례 · 필터 상태 ---------------- */
  function featuredCount() {
    var n = 0;
    for (var i = 0; i < state.all.length; i++) if (state.all[i].featured) n++;
    return n;
  }

  function renderModeUI() {
    if (modeAllN) modeAllN.textContent = String(state.all.length);
    if (modeFeatN) modeFeatN.textContent = String(featuredCount());
    if (modeToggle) {
      Array.prototype.forEach.call(modeToggle.querySelectorAll('.mode-btn'), function (b) {
        b.setAttribute('aria-pressed', b.dataset.mode === state.mode ? 'true' : 'false');
      });
    }
  }

  function renderRegionTabs() {
    var base = baseItems();
    var counts = {};
    base.forEach(function (it) { counts[it.region] = (counts[it.region] || 0) + 1; });
    var tabs = [{ key: '전체', label: '전체', n: base.length, color: '#1B5E3C' }];
    REGION_ORDER.forEach(function (r) {
      tabs.push({ key: r, label: REGION_SHORT[r] || r, n: counts[r] || 0, color: regionColor(r) });
    });
    regionTabs.innerHTML = tabs.map(function (t) {
      return '<button type="button" class="tab" data-region="' + esc(t.key) + '" aria-pressed="' + (state.region === t.key ? 'true' : 'false') + '"' +
        ' style="--c:' + t.color + '"><i class="tdot" aria-hidden="true"></i>' + esc(t.label) + ' <b>' + t.n + '</b></button>';
    }).join('');
  }

  function renderLegend() {
    if (!mapLegend) return;
    mapLegend.innerHTML = '<span class="lg-feat"><i aria-hidden="true"></i>명품 120선(진한 핀)</span>' +
      '<span class="lg-norm"><i aria-hidden="true"></i>일반 구장(작은 핀)</span>' +
      '<span class="lg-approx"><i aria-hidden="true"></i>대략 위치(흐린 핀)</span>' +
      REGION_ORDER.map(function (r) {
        return '<span style="--c:' + regionColor(r) + '"><i aria-hidden="true"></i>' + esc(REGION_SHORT[r] || r) + '</span>';
      }).join('');
  }

  function updateToggles() {
    var base = baseItems();
    var nOutsider = base.filter(function (it) { return it.outsider_access === '가능'; }).length;
    var nHoles = base.filter(function (it) { return Number(it.holes) >= 36; }).length;
    if (btnOutsider) {
      btnOutsider.setAttribute('aria-pressed', state.outsiderOnly ? 'true' : 'false');
      btnOutsider.innerHTML = '외지인 가능만 <b>' + nOutsider + '</b>';
    }
    if (btnHoles) {
      btnHoles.setAttribute('aria-pressed', state.holes36 ? 'true' : 'false');
      btnHoles.innerHTML = '36홀 이상 <b>' + nHoles + '</b>';
    }
    if (btnVisited) {
      btnVisited.setAttribute('aria-pressed', state.visitedOnly ? 'true' : 'false');
      btnVisited.innerHTML = '방문 도장 완료만 <b>' + visitedCount() + '</b>';
    }
  }

  function updateControls() {
    Array.prototype.forEach.call(regionTabs.querySelectorAll('.tab'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.region === state.region ? 'true' : 'false');
    });
    updateToggles();
    renderModeUI();
    if (qClear) qClear.hidden = !state.q;
    if (btnReset) btnReset.hidden = !anyFilterActive();
    if (btnGeo) {
      var on = state.sort === 'distance' && !!state.userPos;
      btnGeo.setAttribute('aria-pressed', on ? 'true' : 'false');
      btnGeo.textContent = on ? '📍 내 주변 거리순 ✓' : '📍 내 주변 거리순';
    }
  }

  function updateProgress() {
    var n = visitedCount();
    var total = baseItems().length || 0;
    if (progN) progN.textContent = String(n);
    if (progTotal) progTotal.textContent = String(total);
    if (progFill) progFill.style.width = (total ? Math.min(100, n / total * 100) : 0) + '%';
    if (progBar) {
      progBar.setAttribute('aria-valuemax', String(total || 100));
      progBar.setAttribute('aria-valuenow', String(n));
    }
  }

  /* ---------------- 렌더: 목록(페이지네이션) ---------------- */
  function cardHTML(it) {
    var a = accessOf(it);
    var sel = state.selectedId === it.id ? ' sel' : '';
    var vis = isVisited(it.id) ? '<em class="card-vis">✓ 도장</em>' : '';
    var dist = '';
    if (state.sort === 'distance' && state.distances && state.distances.has(it.id)) {
      dist = '<span class="tag dist">📍 ' + esc(fmtDist(state.distances.get(it.id))) + '</span>';
    }
    var feat = it.featured ? '<span class="tag feat">★ 명품 120선</span>' : '';
    var coordTag = !hasCoord(it) ? '<span class="tag coord">지도 핀 없음</span>' : (it.coord_approx ? '<span class="tag coord approx">대략 위치</span>' : '');
    return '<li><button type="button" class="card' + sel + '" data-id="' + esc(it.id) + '" aria-label="No. ' + esc(it.id) + ' ' + esc(it.name) + ' 상세 보기">' +
      '<span class="card-num' + (it.featured ? ' feat' : ' norm') + '" style="--c:' + regionColor(it.region) + '">' + esc(it.id) + '</span>' +
      '<span class="card-main">' +
        '<span class="card-name">' + esc(it.name) + vis + '</span>' +
        '<span class="card-meta">' + esc(REGION_SHORT[it.region] || it.region) + '권 · ' + esc(it.sido) + ' ' + esc(it.sigungu) + '</span>' +
        '<span class="card-tags">' +
          '<span class="tag holes">⛳ ' + (it.holes ? esc(it.holes) + '홀' : '홀 수 미확인') + '</span>' +
          (it.outsider_access === '미확인' ? '' : '<span class="tag access ' + a.cls + '">' + esc(a.short) + '</span>') + feat + coordTag + dist +
        '</span>' +
      '</span>' +
      '<span class="card-arrow" aria-hidden="true">›</span>' +
    '</button></li>';
  }

  function renderList(items) {
    if (!listEl) return;
    if (!items.length) {
      listCount.textContent = '조건에 맞는 구장 0곳';
      listEl.innerHTML = '<li class="empty"><strong>조건에 맞는 구장이 없습니다</strong>검색어나 필터를 바꿔 다시 찾아보세요.' +
        '<button type="button" id="empty-reset">조건 모두 풀기</button></li>';
      return;
    }
    listCount.textContent = '구장 ' + items.length + '곳' + (items.length < baseItems().length ? ' / 전체 ' + baseItems().length + '곳' : ' · 전체');
    var shown = Math.min(items.length, state.listLimit);
    var html = items.slice(0, shown).map(cardHTML).join('');
    if (shown < items.length) {
      html += '<li class="more-wrap"><button type="button" class="more-btn" id="load-more">더 보기 (' + shown + ' / ' + items.length + '곳) — 남은 ' + (items.length - shown) + '곳</button></li>';
    }
    listEl.innerHTML = html;
  }

  /* ---------------- 렌더: 지도 마커(번호 핀 직접 표시, 클러스터 없음) ---------------- */
  function createIcon(it) {
    var sel = state.selectedId === it.id;
    var vis = isVisited(it.id);
    var feat = !!it.featured;
    return L.divIcon({
      className: 'pg-icon',
      html: '<div class="pg-pin ' + (feat ? 'feat' : 'norm') + (it.coord_approx ? ' approx' : '') + (sel ? ' sel' : '') + '" style="--c:' + regionColor(it.region) + '">' +
        '<div class="num">' + esc(it.id) + '</div>' +
        (vis ? '<span class="check" aria-hidden="true">✓</span>' : '') +
        '</div>',
      iconSize: feat ? [34, 40] : [26, 32],
      iconAnchor: feat ? [17, 39] : [13, 31],
      tooltipAnchor: [0, feat ? -34 : -26]
    });
  }

  function addMarker(it, lat, lng) {
    var feat = !!it.featured;
    var m = L.marker([lat, lng], {
      icon: createIcon(it),
      title: it.id + ' ' + it.name,
      riseOnHover: true,
      zIndexOffset: state.selectedId === it.id ? 5000 : (feat ? 200 : 0)
    });
    m.on('click', function () { openDetail(it.id, { source: 'map', scrollList: true }); });
    m.bindTooltip(it.id + ' · ' + it.name + (it.coord_approx ? ' (대략 위치)' : ''), { direction: 'top', offset: [0, feat ? -30 : -22], opacity: 0.95 });
    markerGroup.addLayer(m);
    markerById.set(it.id, m);
  }

  /**
   * 같은 좌표(5자리 반올림 기준)에 겹쳐 등록된 구장은 화면에서만 작은 원형으로 흩어 놓아
   * 각각 눌러 선택할 수 있게 합니다. (데이터의 lat/lng는 그대로)
   */
  function renderMarkers(items) {
    if (!map || !markerGroup) return;
    markerGroup.clearLayers();
    markerById.clear();

    var pts = items.filter(hasCoord);
    var groups = {};
    var order = [];
    pts.forEach(function (it) {
      var k = Number(it.lat).toFixed(5) + ',' + Number(it.lng).toFixed(5);
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(it);
    });
    order.forEach(function (k) {
      var g = groups[k];
      if (g.length === 1) { addMarker(g[0], g[0].lat, g[0].lng); return; }
      var n = g.length;
      var r = 0.00028 + 0.00006 * Math.min(n, 6); // 약 30~45m
      g.forEach(function (it, i) {
        var ang = (Math.PI * 2 * i) / n - Math.PI / 2;
        var dLat = r * Math.sin(ang);
        var dLng = r * Math.cos(ang) / Math.cos(Number(it.lat) * Math.PI / 180);
        addMarker(it, Number(it.lat) + dLat, Number(it.lng) + dLng);
      });
    });
  }

  function updateMarker(id) {
    if (!map) return;
    var m = markerById.get(id);
    var it = state.byId.get(id);
    if (!m || !it) return;
    var sel = state.selectedId === id;
    try { m.setZIndexOffset(sel ? 5000 : (it.featured ? 200 : 0)); } catch (e) {}
    var el = (m.getElement && m.getElement()) || null;
    if (el) {
      var pin = el.querySelector('.pg-pin');
      if (pin) { if (sel) pin.classList.add('sel'); else pin.classList.remove('sel'); return; }
    }
    m.setIcon(createIcon(it));
  }

  function refreshMarkerSelection(prevId, nextId) {
    if (!map) return;
    if (prevId && prevId !== nextId) updateMarker(prevId);
    if (nextId) updateMarker(nextId);
  }

  /* ---------------- 지도 ---------------- */
  function showMapBanner(text, withRetry) {
    if (!mapBanner) return;
    mapBanner.innerHTML = '<span>' + esc(text) + '</span>' + (withRetry ? '<button type="button" id="tile-retry">지도 다시 불러오기</button>' : '');
    mapBanner.hidden = false;
  }

  function switchToCarto() {
    if (!map || tileState.cur !== 'osm') return;
    tileState.cur = 'carto';
    map.removeLayer(osmLayer);
    cartoLayer.on('tileerror', function () {
      tileState.cartoErr++;
      if (tileState.cartoErr >= 4 && tileState.cartoOk === 0 && !tileState.done) {
        tileState.done = true;
        showMapBanner('지도 타일을 불러오지 못했습니다. 목록·구장 상세·길찾기 버튼은 그대로 사용할 수 있습니다.', true);
      }
    });
    cartoLayer.on('tileload', function () { tileState.cartoOk++; });
    cartoLayer.addTo(map);
    showMapBanner('기본 지도(OpenStreetMap) 타일을 불러오지 못해 대체 지도(CARTO)로 표시하고 있습니다. 구장 정보·길찾기는 그대로 이용할 수 있습니다.');
  }

  function initMap() {
    var mapEl = $('map');
    if (!window.L || !mapEl) {
      showMapBanner('지도 라이브러리를 불러오지 못했습니다. 목록·구장 상세·길찾기는 그대로 사용할 수 있습니다.');
      if (mapEl) mapEl.style.display = 'none';
      return;
    }
    map = L.map('map', { zoomControl: true, minZoom: 6, maxZoom: 18, worldCopyJump: false });
    map.setView([36.35, 127.8], 7);
    if (map.attributionControl) {
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a> | © OpenStreetMap');
    }

    osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
    });
    cartoLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, subdomains: 'abcd',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>'
    });

    osmLayer.on('tileerror', function () {
      tileState.osmErr++;
      if (tileState.cur === 'osm' && tileState.osmErr >= 4 && tileState.osmOk === 0) switchToCarto();
    });
    osmLayer.on('tileload', function () { tileState.osmOk++; });
    osmLayer.addTo(map);

    // 클러스터 없이 모든 구장을 개별 번호 핀으로 표시
    markerGroup = L.layerGroup().addTo(map);

    window.addEventListener('resize', function () {
      if (map) map.invalidateSize();
    });
  }

  function focusMapOn(it) {
    if (!map || !hasCoord(it)) return;
    var z = Math.max(map.getZoom(), 12);
    var desktop = window.matchMedia('(min-width: 900px)').matches;
    var px = 0, py = 0;
    if (desktop && sheet && sheet.classList.contains('open')) {
      var w = Math.min(470, window.innerWidth);
      px = Math.round(w / 2);
    }
    var pt = map.project([it.lat, it.lng], z);
    var center = map.unproject(pt.add([px, py]), z);
    map.setView(center, z, { animate: true });
  }

  /* ---------------- 딥링크 해시 ---------------- */
  function parseHash() {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h) return null;
    var m = /^(?:parkgolf-)?0*(\d{1,4})$/i.exec(h);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    if (n < 1 || n > state.all.length) return null;
    var id = pad3(n);
    return state.byId.has(id) ? id : null;
  }

  function setHash(id, push) {
    var target = '#' + id;
    if (location.hash === target) return;
    try {
      if (push) history.pushState({ pg: id }, '', target);
      else history.replaceState({ pg: id }, '', target);
    } catch (e) { location.hash = id; }
  }

  function applyHashFromLocation(opts) {
    opts = opts || {};
    var raw = (location.hash || '').replace(/^#/, '');
    if (!raw) {
      if (state.selectedId) closeDetail({ fromPop: true });
      return;
    }
    var id = parseHash();
    if (!id) return; // 없는 번호·형식이 맞지 않는 해시는 무시하고 현재 화면을 유지
    var it = state.byId.get(id);
    if (it && state.mode === 'featured' && !it.featured) {
      // 명품 120선 보기 중 일반 구장 딥링크 → 전체 보기로 전환
      state.mode = 'all';
      applyFilters({ fit: false });
    }
    if (state.selectedId !== id) openDetail(id, { source: opts.source || 'hash', scrollList: !!opts.initial, focus: false });
  }

  /* ---------------- 상세 시트 ---------------- */
  function kakaoUrl(it) {
    if (hasCoord(it)) return 'https://map.kakao.com/link/to/' + encodeURIComponent(it.name) + ',' + it.lat + ',' + it.lng;
    return 'https://map.kakao.com/link/search/' + encodeURIComponent(it.sigungu + ' ' + it.name);
  }
  function naverUrl(it) {
    return 'https://map.naver.com/v5/search/' + encodeURIComponent(it.sigungu + ' ' + it.name);
  }
  function tmapUrl(it) {
    return 'tmap://route?goalname=' + encodeURIComponent(it.name) + '&goalx=' + it.lng + '&goaly=' + it.lat;
  }
  function googleUrl(it) {
    return 'https://www.google.com/maps/dir/?api=1&destination=' + it.lat + '%2C' + it.lng + '&travelmode=driving';
  }

  /* ---------------- 전화 걸기(tel:) ---------------- */
  // tel: 링크에는 숫자·하이픈만 남긴 정규화 값을 사용합니다(예: 031-989-7697 → tel:031-989-7697)
  function telHref(p) {
    return 'tel:' + String(p == null ? '' : p).replace(/[^0-9-]/g, '');
  }
  var PHONE_SOURCE_LABEL = { '공식': '공식 안내 확인' };

  function altPhoneRows(alts, title) {
    if (!alts || !alts.length) return '';
    var rows = alts.map(function (a) {
      var ap = typeof a === 'string' ? a : (a && a.phone);
      if (!ap) return '';
      var al = typeof a === 'string' ? '' : (a && a.label ? a.label : '');
      return '<a class="alt-tel" href="' + esc(telHref(ap)) + '" aria-label="' + esc(ap) + (al ? ' ' + esc(al) : '') + ' 전화 걸기">' +
        '<span class="alt-num">☎ ' + esc(ap) + '</span>' +
        (al ? '<span class="alt-label">' + esc(al) + '</span>' : '') +
        '<span class="alt-go" aria-hidden="true">전화 걸기 ›</span>' +
      '</a>';
    }).join('');
    if (!rows) return '';
    return '<div class="phone-alts">' +
      '<span class="alts-title">' + esc(title || '다른 번호') + '</span>' + rows + '</div>';
  }

  function phoneHTML(it) {
    var st = it.phone_source_type || '';
    var meta = (st && PHONE_SOURCE_LABEL[st])
      ? '<p class="phone-meta">' + esc(PHONE_SOURCE_LABEL[st]) + '</p>' : '';

    if (it.phone) {
      return '<section class="blk phone-blk" aria-labelledby="phone-h">' +
        '<h3 id="phone-h">전화 문의</h3>' +
        '<div class="phone-main">' +
          '<div class="phone-info">' +
            '<strong class="phone-num">' + esc(it.phone) + '</strong>' +
            (it.phone_label ? '<span class="phone-label">' + esc(it.phone_label) + '</span>' : '') +
          '</div>' +
          '<a class="callbtn" href="' + esc(telHref(it.phone)) + '" aria-label="' + esc(it.phone) + ' 전화 걸기"><span class="call-ico" aria-hidden="true">📞</span> 전화 걸기</a>' +
        '</div>' +
        altPhoneRows(it.alt_phones, '다른 번호') +
        meta +
      '</section>';
    }

    return '<section class="blk phone-blk unknown" aria-labelledby="phone-h">' +
      '<h3 id="phone-h">전화 문의</h3>' +
      '<div class="phone-unknown" role="note"><strong>전화번호 미확인</strong>' +
        '<span>이 구장은 공개된 전화번호가 확인되지 않았습니다. 방문 전 해당 지자체(시·군) 담당 부서에 운영 여부를 확인하세요.</span></div>' +
      altPhoneRows(it.alt_phones, '참고 번호') +
      meta +
    '</section>';
  }

  function alertHTML(it) {
    var acc = it.outsider_access;
    if (acc === '불가·제한') {
      return '<div class="alert no" role="note"><strong>⚠ 외지인 이용이 불가하거나 제한되는 구장입니다</strong>공식 안내에서 그렇게 확인된 구장입니다. 아래 ‘외지인 이용 안내’와 공식 안내를 꼭 확인하세요.</div>';
    }
    if (acc === '미확인') {
      return '<div class="alert chk" role="note"><strong>외지인 이용 미확인 구장입니다</strong>외지인 이용 가능 여부가 공식 안내에서 확인되지 않았습니다. 가능하다고 보지 마시고, 방문 전에 운영 기관에 꼭 확인하세요.</div>';
    }
    return '';
  }

  function sheetHTML(it) {
    var a = accessOf(it);
    var rec = getRecord(it.id) || { visited: false, date: '', score: '', memo: '' };
    var visited = !!rec.visited;
    var official = it.official_url
      ? '<a class="btn-official" href="' + esc(it.official_url) + '" target="_blank" rel="noopener noreferrer">공식 안내·예약 페이지 열기 ↗</a>' +
        '<p class="tiny">지자체·시설관리공단 공식 페이지입니다. 운영시간·휴장일·요금·예약 방법을 확인하세요.</p>'
      : '<p class="no-official">공식 안내·예약 링크가 확인되지 않은 구장입니다. 방문 전에 해당 지자체(시·군) 담당 부서에 운영 여부·외지인 이용 조건을 확인하세요.</p>';

    var featBadge = it.featured ? '<span class="badge feat">★ 명품 120선' + (it.featured_rank ? ' ' + esc(it.featured_rank) + '위' : '') + '</span>' : '';
    var coordBadge = !hasCoord(it) ? '<span class="badge coord">지도 핀 없음 · 카카오맵 검색으로 안내</span>' : (it.coord_approx ? '<span class="badge coord approx">대략 위치(동·리 중심)</span>' : '');
    var noteBlk = it.note ? '<section class="blk"><h3>등재 메모</h3><p>' + esc(it.note) + '</p></section>' : '';

    var mini = '';
    var mins = [];
    if (it.operator) mins.push('<div class="mini"><h4>운영기관</h4><p>' + esc(it.operator) + '</p></div>');
    if (it.fee) mins.push('<div class="mini"><h4>이용요금</h4><p>' + esc(it.fee) + '</p></div>');
    if (it.reservation) mins.push('<div class="mini"><h4>예약</h4><p>' + esc(it.reservation) + '</p></div>');
    if (it.hours) mins.push('<div class="mini"><h4>운영시간</h4><p>' + esc(it.hours) + '</p></div>');
    if (it.closed) mins.push('<div class="mini"><h4>휴무일</h4><p>' + esc(it.closed) + '</p></div>');
    if (mins.length) mini = '<div class="mini-grid">' + mins.join('') + '</div>';

    return '' +
      '<div class="sheet-head">' +
        '<div class="sheet-num' + (it.featured ? ' feat' : ' norm') + '" style="--c:' + regionColor(it.region) + '">No. ' + esc(it.id) + '</div>' +
        '<div>' +
          '<h2 id="sheet-title">' + esc(it.name) + '</h2>' +
          '<p class="sheet-sub">' + esc(it.region) + ' · ' + esc(it.sido) + ' ' + esc(it.sigungu) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="badges">' +
        '<span class="badge holes">⛳ ' + (it.holes ? esc(it.holes) + '홀' : '홀 수 미확인') + '</span>' +
        (it.outsider_access === '미확인' ? '' : '<span class="badge access ' + a.cls + '">' + esc(a.long) + '</span>') +
        featBadge + coordBadge +
        '<span class="badge visited" id="stamp-badge"' + (visited ? '' : ' hidden') + '>✓ 방문 도장 완료' + (rec.date ? ' · ' + esc(rec.date) : '') + '</span>' +
      '</div>' +
      alertHTML(it) +
      noteBlk +
      phoneHTML(it) +
      '<section class="blk"><h3>외지인 이용 안내</h3><p>' + esc(it.outsider_note) + '</p>' +
        (it.outsider_fee ? '<p><strong>외지인 요금:</strong> ' + esc(it.outsider_fee) + '</p>' : '') +
        (it.outsider_reservation ? '<p><strong>외지인 예약:</strong> ' + esc(it.outsider_reservation) + '</p>' : '') +
      '</section>' +
      '<section class="blk"><h3>주소</h3><p class="addr">' + esc(it.address) + '</p>' +
        '<button type="button" class="btn-soft" id="copy-addr">📋 주소 복사</button></section>' +
      mini +
      '<section class="blk"><h3>공식 안내·예약</h3>' + official + '</section>' +
      '<section class="blk"><h3>' + (hasCoord(it) ? '원터치 길찾기' : '카카오맵에서 찾기') + '</h3>' +
        '<div class="nav-grid">' +
          '<a class="navbtn kakao" href="' + esc(kakaoUrl(it)) + '" target="_blank" rel="noopener noreferrer">' + (hasCoord(it) ? '카카오맵 길찾기' : '카카오맵 검색') + '</a>' +
          '<a class="navbtn naver" href="' + esc(naverUrl(it)) + '" target="_blank" rel="noopener noreferrer">네이버지도 검색</a>' +
          (hasCoord(it) ? '<a class="navbtn tmap" href="' + esc(tmapUrl(it)) + '">티맵 길찾기</a>' +
          '<a class="navbtn google" href="' + esc(googleUrl(it)) + '" target="_blank" rel="noopener noreferrer">구글지도 길찾기</a>' : '') +
        '</div>' +
        '<p class="tiny">' + (!hasCoord(it)
          ? '이 구장은 좌표가 확인되지 않아 지도 핀이 없습니다. 카카오맵·네이버지도에서 구장명으로 검색해 위치를 확인하세요.'
          : (it.coord_approx
            ? '지도 핀은 동·리 중심의 대략 위치입니다. 실제 구장 입구와 다를 수 있으니 주소와 카카오맵 검색 결과를 함께 확인하세요.'
            : '버튼을 누르면 목적지가 ‘' + esc(it.name) + '’으로 채워진 지도가 열립니다.')) + '</p>' +
      '</section>' +
      '<section class="blk"><h3>나만의 완주 도장 &amp; 스코어 메모</h3>' +
        '<button type="button" class="stamp-btn" id="stamp-btn" aria-pressed="' + (visited ? 'true' : 'false') + '">' +
          (visited ? '✓ 방문 도장 완료 · 누르면 취소' : '○ 방문 도장 찍기') + '</button>' +
        '<div class="form-row"><label for="v-date">방문일<input type="date" id="v-date" value="' + esc(rec.date) + '"></label></div>' +
        '<div class="form-row"><label for="v-score">타수 (1라운드)<input type="number" id="v-score" inputmode="numeric" min="1" max="999" placeholder="예: 42" value="' + esc(rec.score) + '"></label></div>' +
        '<div class="form-row"><label for="v-memo">한 줄 메모<input type="text" id="v-memo" maxlength="120" placeholder="예: 아침 안개 낀 강변 코스, 다시 오고 싶다" value="' + esc(rec.memo) + '"></label></div>' +
        '<p class="save-state" id="save-state">기록은 이 기기(브라우저)에만 저장됩니다.</p>' +
      '</section>' +
      '<section class="blk"><h3>출처</h3>' +
        '<p>현장 사정(휴장·요금·외지인 규정)은 달라질 수 있으니 방문 전 공식 안내를 확인하세요.</p>' +
        '<p class="tiny">' + esc(String(it.source || '').replace(/\s*\(\d{4}-\d{2}-\d{2} 확인\)/g, '')) + '</p>' +
      '</section>';
  }

  function renderSheet(it, opts) {
    opts = opts || {};
    var top = opts.keepScroll && sheetBody ? sheetBody.scrollTop : 0;
    sheetBody.innerHTML = sheetHTML(it);
    sheetBody.scrollTop = top;
    updateSaveStateDefault();
  }

  function updateSaveStateDefault() {
    var el = $('save-state');
    if (el) { el.textContent = '기록은 이 기기(브라우저)에만 저장됩니다.'; el.classList.remove('ok'); }
  }

  function openSheetUI() {
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    var mobile = window.matchMedia('(max-width: 899px)').matches;
    if (mobile) {
      backdrop.hidden = false;
      requestAnimationFrame(function () { backdrop.classList.add('show'); });
      document.body.style.overflow = 'hidden';
    }
  }

  function hideSheetUI() {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    backdrop.classList.remove('show');
    document.body.style.overflow = '';
    setTimeout(function () {
      if (!sheet.classList.contains('open')) backdrop.hidden = true;
    }, 230);
  }

  function updateCardSelection(prevId, nextId, scrollList) {
    if (prevId && prevId !== nextId) {
      var p = listEl.querySelector('.card[data-id="' + prevId + '"]');
      if (p) p.classList.remove('sel');
    }
    if (nextId) {
      var c = listEl.querySelector('.card[data-id="' + nextId + '"]');
      if (c) {
        c.classList.add('sel');
        if (scrollList) {
          try { c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
        }
      }
    }
  }

  function openDetail(id, opts) {
    opts = opts || {};
    var it = state.byId.get(id);
    if (!it) return;
    var prev = state.selectedId;
    state.selectedId = id;
    renderSheet(it);
    openSheetUI();
    refreshMarkerSelection(prev, id);
    updateCardSelection(prev, id, !!opts.scrollList);
    focusMapOn(it);
    if (opts.source !== 'hash' && opts.source !== 'pop' && opts.source !== 'init') {
      setHash(id, opts.source === 'click' || opts.source === 'map');
    }
    document.title = 'No. ' + it.id + ' ' + it.name + ' — 전국 파크골프 지도';
    if (opts.focus && sheetClose) {
      try { sheetClose.focus({ preventScroll: true }); } catch (e) { sheetClose.focus(); }
    }
  }

  function closeDetail(opts) {
    opts = opts || {};
    var prev = state.selectedId;
    if (!prev) return;
    state.selectedId = null;
    hideSheetUI();
    refreshMarkerSelection(prev, null);
    updateCardSelection(prev, null, false);
    document.title = BASE_TITLE;
    if (!opts.fromPop) {
      if (history.state && history.state.pg) {
        history.back();
      } else {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      }
    }
    if (opts.userClose) {
      var c = listEl.querySelector('.card[data-id="' + prev + '"]');
      if (c && !window.matchMedia('(max-width: 899px)').matches) {
        try { c.focus({ preventScroll: true }); } catch (e) {}
      }
    }
  }

  /* ---------------- 도장·메모 ---------------- */
  function afterRecordChange(id) {
    updateProgress();
    updateToggles();
    state.filtered = getFiltered();
    renderList(state.filtered);
    updateMarker(id);
    updateCardSelection(null, id, false);
  }

  function syncStampBadge(rec) {
    var b = $('stamp-badge');
    if (!b) return;
    if (rec && rec.visited) {
      b.hidden = false;
      b.textContent = '✓ 방문 도장 완료' + (rec.date ? ' · ' + rec.date : '');
    } else {
      b.hidden = true;
    }
  }

  function flashSaved() {
    var el = $('save-state');
    if (!el) return;
    el.textContent = '✓ 저장됨 · 이 기기에만 보관합니다';
    el.classList.add('ok');
    clearTimeout(saveStateTimer);
    saveStateTimer = setTimeout(updateSaveStateDefault, 2200);
  }

  function toggleStamp() {
    var id = state.selectedId;
    if (!id) return;
    var rec = ensureRecord(id);
    rec.visited = !rec.visited;
    if (rec.visited && !rec.date) rec.date = todayISO();
    saveVisits();
    var it = state.byId.get(id);
    renderSheet(it, { keepScroll: true });
    afterRecordChange(id);
    toast(rec.visited ? '방문 도장을 찍었습니다 ✓' : '방문 도장을 취소했습니다');
  }

  function updateRecord(field, value) {
    var id = state.selectedId;
    if (!id) return;
    var rec = ensureRecord(id);
    rec[field] = value;
    if (!rec.visited) {
      rec.visited = true;
      if (!rec.date) rec.date = todayISO();
      var dateEl = $('v-date');
      if (dateEl && !dateEl.value && rec.date) dateEl.value = rec.date;
      var btn = $('stamp-btn');
      if (btn) { btn.setAttribute('aria-pressed', 'true'); btn.textContent = '✓ 방문 도장 완료 · 누르면 취소'; }
    }
    saveVisits();
    syncStampBadge(rec);
    flashSaved();
    afterRecordChange(id);
  }

  /* ---------------- 주소 복사 ---------------- */
  function copyAddress() {
    var id = state.selectedId;
    if (!id) return;
    var text = state.byId.get(id).address;
    var done = function (ok) {
      toast(ok ? '주소를 복사했습니다: ' + text : '주소를 복사하지 못했습니다. 주소 부분을 길게 눌러 직접 복사해 주세요.');
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { ok = false; }
    done(ok);
  }

  /* ---------------- 내 주변 거리순(Geolocation) ---------------- */
  function setGeoNote(text, cls, showReset) {
    if (!geoNote) return;
    geoNote.hidden = false;
    geoNote.className = 'geo-note' + (cls ? ' ' + cls : '');
    geoNote.innerHTML = '<span>' + esc(text) + '</span>' + (showReset ? '<button type="button" id="geo-reset">번호순으로 되돌리기</button>' : '');
  }
  function showMe(lat, lng) {
    if (!map) return;
    if (meMarker) { map.removeLayer(meMarker); meMarker = null; }
    meMarker = L.marker([lat, lng], {
      icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }),
      interactive: false, keyboard: false, zIndexOffset: 900
    }).addTo(map);
  }
  function removeMe() {
    if (map && meMarker) { map.removeLayer(meMarker); meMarker = null; }
  }

  function onGeoClick() {
    if (!('geolocation' in navigator)) {
      setGeoNote('이 브라우저에서는 위치 기능을 사용할 수 없습니다. 권역 탭과 검색으로 가까운 구장을 찾아보세요.', 'warn', false);
      return;
    }
    btnGeo.disabled = true;
    btnGeo.textContent = '📍 위치 확인 중…';
    navigator.geolocation.getCurrentPosition(onGeoOk, onGeoErr, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  }

  function onGeoOk(pos) {
    btnGeo.disabled = false;
    var lat = pos.coords.latitude, lng = pos.coords.longitude;
    state.userPos = { lat: lat, lng: lng };
    state.distances = new Map();
    state.all.forEach(function (it) { if (hasCoord(it)) state.distances.set(it.id, haversine(lat, lng, it.lat, it.lng)); });
    state.sort = 'distance';
    updateControls();
    setGeoNote('현재 위치(위도 ' + lat.toFixed(3) + ', 경도 ' + lng.toFixed(3) + ')에서 가까운 순으로 정렬했습니다. 구장 카드의 파란 거리 표시를 보세요.', 'ok', true);
    showMe(lat, lng);
    applyFilters({ fit: false });
    var mobile = window.matchMedia('(max-width: 899px)').matches;
    if (mobile && listCount) {
      try { listCount.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
    }
  }

  function onGeoErr(err) {
    btnGeo.disabled = false;
    updateControls();
    var msg;
    if (err && err.code === 1) {
      msg = '위치 권한이 거부되어 있습니다. 브라우저 주소창의 자물쇠(또는 설정)에서 위치 권한을 ‘허용’으로 바꾸면 가까운 구장을 거리순으로 볼 수 있습니다. 권역 탭·검색으로도 찾을 수 있습니다.';
    } else if (err && err.code === 3) {
      msg = '위치 확인 시간이 초과되었습니다. 잠시 후 다시 눌러 보세요. 권역 탭·검색으로도 찾을 수 있습니다.';
    } else {
      msg = '현재 위치를 확인할 수 없습니다. 실내이거나 위치 서비스가 꺼져 있으면 실패할 수 있습니다. 잠시 후 다시 눌러 보세요. 권역 탭·검색으로도 찾을 수 있습니다.';
    }
    setGeoNote(msg, 'err', false);
  }

  function resetSortToId() {
    state.sort = 'id';
    state.userPos = null;
    state.distances = null;
    removeMe();
    if (geoNote) geoNote.hidden = true;
    updateControls();
    applyFilters({ fit: false });
  }

  /* ---------------- 필터 초기화 / 모드 전환 ---------------- */
  function resetFilters() {
    state.region = '전체';
    state.q = '';
    state.outsiderOnly = false;
    state.holes36 = false;
    state.visitedOnly = false;
    if (qEl) qEl.value = '';
    applyFilters({ fit: true });
  }

  function setMode(mode) {
    if (mode !== 'all' && mode !== 'featured') return;
    if (state.mode === mode) return;
    state.mode = mode;
    renderRegionTabs();
    applyFilters({ fit: true });
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bindEvents() {
    // 보기 범위 토글(전체 / 명품 120선)
    if (modeToggle) {
      modeToggle.addEventListener('click', function (e) {
        var b = e.target.closest('.mode-btn');
        if (!b) return;
        setMode(b.dataset.mode);
      });
    }

    // 검색
    qEl.addEventListener('input', function () {
      state.q = qEl.value;
      applyFilters({ fit: false });
    });
    qEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); qEl.blur(); applyFilters({ fit: true }); }
    });
    qClear.addEventListener('click', function () {
      qEl.value = ''; state.q = ''; applyFilters({ fit: true }); qEl.focus();
    });

    // 권역 탭
    regionTabs.addEventListener('click', function (e) {
      var b = e.target.closest('.tab');
      if (!b) return;
      state.region = b.dataset.region || '전체';
      applyFilters({ fit: true });
    });

    // 토글 필터
    btnOutsider.addEventListener('click', function () { state.outsiderOnly = !state.outsiderOnly; applyFilters({ fit: true }); });
    btnHoles.addEventListener('click', function () { state.holes36 = !state.holes36; applyFilters({ fit: true }); });
    btnVisited.addEventListener('click', function () {
      state.visitedOnly = !state.visitedOnly;
      if (state.visitedOnly && visitedCount() === 0) toast('아직 방문 도장을 찍은 구장이 없습니다. 구장 상세에서 도장을 찍어 보세요.');
      applyFilters({ fit: true });
    });
    btnReset.addEventListener('click', resetFilters);
    btnGeo.addEventListener('click', onGeoClick);

    geoNote.addEventListener('click', function (e) {
      if (e.target.closest('#geo-reset')) resetSortToId();
    });

    // 목록(카드 클릭·더 보기·빈 결과 버튼)
    listEl.addEventListener('click', function (e) {
      if (e.target.closest('#load-more')) {
        state.listLimit += PAGE_SIZE;
        renderList(state.filtered);
        return;
      }
      if (e.target.closest('#empty-reset')) { resetFilters(); return; }
      if (e.target.closest('#empty-reload')) { location.reload(); return; }
      var card = e.target.closest('.card');
      if (card && card.dataset.id) openDetail(card.dataset.id, { source: 'click', focus: true });
    });

    // 지도 배너(다시 불러오기)
    if (mapBanner) {
      mapBanner.addEventListener('click', function (e) {
        if (e.target.closest('#tile-retry')) location.reload();
      });
    }

    // 글씨 크기
    $('scale-down').addEventListener('click', function () {
      applyScale((parseInt(document.documentElement.getAttribute('data-scale'), 10) || 1) - 1);
    });
    $('scale-up').addEventListener('click', function () {
      applyScale((parseInt(document.documentElement.getAttribute('data-scale'), 10) || 1) + 1);
    });

    // 시트 닫기·배경·Esc
    sheetClose.addEventListener('click', function () { closeDetail({ userClose: true }); });
    backdrop.addEventListener('click', function () { closeDetail({ userClose: true }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.selectedId) closeDetail({ userClose: true });
    });

    // 시트 내부 동작(위임)
    sheetBody.addEventListener('click', function (e) {
      if (e.target.closest('#copy-addr')) { copyAddress(); return; }
      if (e.target.closest('#stamp-btn')) { toggleStamp(); return; }
    });
    sheetBody.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'v-date') updateRecord('date', t.value);
      else if (t.id === 'v-score') updateRecord('score', t.value);
    });
    sheetBody.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'v-memo') updateRecord('memo', t.value);
    });

    // 해시 딥링크(주소 변경·뒤로 가기)
    window.addEventListener('hashchange', function () { applyHashFromLocation({ source: 'hash' }); });
    window.addEventListener('popstate', function () { applyHashFromLocation({ source: 'pop' }); });
  }

  /* ---------------- 데이터 불러오기 ---------------- */
  function showLoadError(err) {
    if (listCount) listCount.textContent = '데이터를 불러오지 못했습니다';
    if (listEl) {
      listEl.innerHTML = '<li class="empty"><strong>구장 데이터를 불러오지 못했습니다</strong>인터넷 연결을 확인한 뒤 다시 열어 주세요.' +
        '<button type="button" id="empty-reload">다시 불러오기</button></li>';
    }
    showMapBanner('구장 데이터를 불러오지 못해 지도를 표시할 수 없습니다. 다시 불러와 주세요.', true);
    if (window.console && console.error) console.error('[parkgolf] data load failed', err);
  }

  function initApp() {
    qEl = $('q'); qClear = $('q-clear'); regionTabs = $('region-tabs');
    modeToggle = $('mode-toggle'); modeAllN = $('mode-all-n'); modeFeatN = $('mode-feat-n'); h1Count = $('h1-count');
    btnOutsider = $('f-outsider'); btnHoles = $('f-holes'); btnVisited = $('f-visited');
    btnGeo = $('btn-geo'); btnReset = $('btn-reset'); geoNote = $('geo-note');
    listEl = $('list'); listCount = $('list-count');
    progN = $('prog-n'); progTotal = $('prog-total'); progFill = $('prog-fill'); progBar = $('prog-bar');
    sheet = $('sheet'); sheetBody = $('sheet-body'); sheetClose = $('sheet-close');
    backdrop = $('backdrop'); toastEl = $('toast'); mapBanner = $('map-banner'); mapLegend = $('map-legend');

    loadScale();
    loadVisits();
    bindEvents();

    fetch(DATA_URL, { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!Array.isArray(data) || !data.length) throw new Error('데이터 형식이 올바르지 않습니다');
        state.all = data.slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
        state.byId = new Map();
        state.all.forEach(function (it) { state.byId.set(it.id, it); });

        var total = state.all.length;
        BASE_TITLE = '전국 파크골프 지도 (공공데이터 ' + total + '곳) — 세라북스';
        document.title = BASE_TITLE;
        if (h1Count) h1Count.textContent = '(공공데이터 ' + total + '곳)';
        var mapEl = $('map');
        if (mapEl) mapEl.setAttribute('aria-label', '전국 파크골프장 ' + total + '곳 지도');

        initMap();
        renderLegend();
        renderModeUI();
        renderRegionTabs();
        updateProgress();
        applyFilters({ fit: true });
        applyHashFromLocation({ source: 'init', initial: true });

        if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
          // 페이지 load 가 이미 끝난 뒤 데이터 응답이 오면 load 이벤트를 놓치므로 상태를 확인해 바로 등록합니다.
          var regSW = function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); };
          if (document.readyState === 'complete') regSW();
          else window.addEventListener('load', regSW);
        }
      })
      .catch(function (err) {
        showLoadError(err);
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
  else initApp();
})();
