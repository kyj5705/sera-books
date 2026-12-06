/* ── 3쿠션 시스템 뷰어 — 이 기기 저장 · 글씨 크기 ─────────────────────────
   화면에 먼저 쓰는 값은 이 기기(localStorage)에 두고, Google 로그인하면
   users/{uid}.billiards 한 칸에 올려 기기끼리 이어 씁니다.
   (고사성어·팝송·섬노래 앱의 memory · quizBest 는 건드리지 않습니다.)
   ───────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var KEY = 'billiards.v1.';
  var MAPS = ['fav', 'prac', 'routine', 'memo'];
  var subs = [];

  function read(k, d) {
    try { var v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); }
    catch (e) { return d; }
  }
  function write(k, v) {
    try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {}
  }
  function clampCue(v) { v = Math.round(Number(v) || 0); return Math.max(-3, Math.min(3, v)); }

  var data = read('data', {});
  if (!data || typeof data !== 'object') data = {};
  MAPS.forEach(function (k) { if (!data[k] || typeof data[k] !== 'object') data[k] = {}; });
  data.fontScale = [1, 2, 3].indexOf(Number(data.fontScale)) >= 0 ? Number(data.fontScale) : 1;
  data.cueCorr = clampCue(data.cueCorr);

  var scaleSet = read('scaleSet', false) === true;   // 이 기기에서 직접 고른 적 있음
  var cueSet = read('cueSet', false) === true;
  var cloud = null, pushTimer = null, pending = null;

  function applyScale() {
    document.documentElement.setAttribute('data-scale', String(data.fontScale));
    var btns = document.querySelectorAll('#fsz [data-fs]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed',
        String(Number(btns[i].getAttribute('data-fs')) === data.fontScale));
    }
  }
  function emit() {
    for (var i = 0; i < subs.length; i++) { try { subs[i](data); } catch (e) {} }
  }
  function mergePatch(a, b) {
    var o = {}, k, j, m;
    for (k in a) o[k] = a[k];
    for (k in b) {
      if (o[k] && typeof o[k] === 'object' && b[k] && typeof b[k] === 'object') {
        m = {};
        for (j in o[k]) m[j] = o[k][j];
        for (j in b[k]) m[j] = b[k][j];
        o[k] = m;
      } else o[k] = b[k];
    }
    return o;
  }
  function commit(patch) {
    write('data', data);
    emit();
    if (!cloud || !patch) return;
    pending = pending ? mergePatch(pending, patch) : patch;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      var p = pending; pending = null;
      if (p) { try { cloud(p); } catch (e) {} }
    }, 600);
  }

  var B = {
    data: data,
    onChange: function (fn) { subs.push(fn); try { fn(data); } catch (e) {} },

    /* ── 글씨 크기 ───────────────────────────────────────────── */
    setScale: function (n, byUser) {
      n = Number(n);
      if ([1, 2, 3].indexOf(n) < 0) return;
      data.fontScale = n;
      if (byUser) { scaleSet = true; write('scaleSet', true); }
      applyScale();
      commit({ fontScale: n });
    },
    applyScale: applyScale,

    /* ── 오늘 이 대의 쿠션 보정 (−3 ~ +3) ────────────────────── */
    setCue: function (v, byUser) {
      data.cueCorr = clampCue(v);
      if (byUser) { cueSet = true; write('cueSet', true); }
      commit({ cueCorr: data.cueCorr });
    },
    getCue: function () { return data.cueCorr; },

    /* ── 샷 즐겨찾기 · 연습 체크 · 30일 루틴 ─────────────────── */
    has: function (kind, id) { return !!(data[kind] && data[kind][id]); },
    toggle: function (kind, id) {
      if (!data[kind]) data[kind] = {};
      var on = !data[kind][id], p = {};
      p[kind] = {};
      if (on) { data[kind][id] = 1; p[kind][id] = true; }
      else { delete data[kind][id]; p[kind][id] = null; }   // null = 서버에서도 지움
      commit(p);
      return on;
    },
    count: function (kind) { return Object.keys(data[kind] || {}).length; },
    clear: function (kind) {
      var old = data[kind] || {}, p = {};
      p[kind] = {};
      Object.keys(old).forEach(function (id) { p[kind][id] = null; });
      data[kind] = {};
      commit(p);
    },

    /* ── 14장 메모 ──────────────────────────────────────────── */
    setMemo: function (k, v) {
      if (!data.memo) data.memo = {};
      var p = { memo: {} };
      if (v) { data.memo[k] = v; p.memo[k] = v; } else { delete data.memo[k]; p.memo[k] = null; }
      commit(p);
    },
    getMemo: function (k) { return (data.memo || {})[k] || ''; },

    /* ── 서버 값 받아오기 ───────────────────────────────────── */
    // 이 기기에서 직접 고른 값이 있으면 그 값을 지키고, 없으면 서버 값을 따른다.
    // 체크·즐겨찾기는 합집합(어느 기기에서든 켠 것은 남긴다).
    adopt: function (remote) {
      if (!remote || typeof remote !== 'object') return false;
      var changed = false;
      var rf = Number(remote.fontScale);
      if (!scaleSet && [1, 2, 3].indexOf(rf) >= 0 && rf !== data.fontScale) {
        data.fontScale = rf; changed = true;
      }
      var rc = Number(remote.cueCorr);
      if (!cueSet && !isNaN(rc) && clampCue(rc) !== data.cueCorr && rc !== 0) {
        data.cueCorr = clampCue(rc); changed = true;
      }
      MAPS.forEach(function (kind) {
        var m = remote[kind];
        if (!m || typeof m !== 'object') return;
        if (!data[kind]) data[kind] = {};
        Object.keys(m).forEach(function (id) {
          if (m[id] === null || m[id] === false || m[id] === '') return;
          if (data[kind][id] === undefined) { data[kind][id] = m[id]; changed = true; }
        });
      });
      if (changed) { write('data', data); applyScale(); emit(); }
      return changed;
    },
    snapshot: function () { return JSON.parse(JSON.stringify(data)); },

    /* ── 클라우드 연결부(sera-auth.js 가 붙인다) ─────────────── */
    cloudPush: function (fn) { cloud = fn; if (fn) fn({ all: true }); },
    pushAll: function () { if (cloud) { try { cloud({ all: true }); } catch (e) {} } },

    /* ── 인증 모듈이 준비되면 알려 준다 ──────────────────────── */
    whenAuth: function (fn) {
      if (window.SeraAuth) { fn(window.SeraAuth); return; }
      document.addEventListener('sera:auth', function () { fn(window.SeraAuth); }, { once: true });
    }
  };
  window.SeraB = B;

  function bindFont() {
    var box = document.getElementById('fsz');
    if (!box) return;
    var btns = box.querySelectorAll('[data-fs]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (e) {
        B.setScale(Number(e.currentTarget.getAttribute('data-fs')), true);
      });
    }
  }
  function boot() { applyScale(); bindFont(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
