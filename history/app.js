/* ── 『중학 역사 브릿지』(중학교 역사 13단원 → 2028학년도 고1 한국사) 독자 전용 학습 웹앱 ──
   책 Ⅰ~Ⅷ장 + 특강 A·B·C + 부록 A 본문을 그대로 읽고, 실전 132문항(Ⅰ~Ⅷ장 112 + 특강 C 20)을
   5지선다로 풀며 보기 ①~⑤ 하나하나의 판정(사실 ○ · 오류 × · 정답)과 근거를 확인한다. 오답은 3일·7일 복습으로 다시 만난다.
   연표 247행을 세계사·한국사 두 레인으로 따로 볼 수 있다. 2026-12-13부터 로그인·인증 없이 전체가 열린다.
   ───────────────────────────────────────────────────────────────────────── */
import {
  state as AUTH, onChange as onAuth, isOpen, login, logout, refresh, clearCloud,
  submitRequest, loadMyRequests, redeemCode, adminLoad, adminDecide, adminIssue,
  buyFullUnlock, restorePurchases
} from './sera-auth.js?v=20270101iap1';

const D = window.HISTORY_DATA;
const UNITS = D.units;
const U = {};
UNITS.forEach(u => { U[u.id] = u; });
const Q = {}, ALLQ = [];
UNITS.forEach(u => u.quiz.forEach(q => { q.unit = u.id; Q[q.id] = q; ALLQ.push(q); }));
/* 전체 132문항 = Ⅰ~Ⅷ장 112(책 ④ QR 훈련 그대로) + 특강 C 자료 해석 20 */
const TOTALN = ALLQ.length;
/* 인증 잠금 없음 — Ⅰ~Ⅷ장·특강·부록 A 문항이 모두 열린다 */
const lockedQ = q => !!(q.premium && !isOpen());
const openIds = u => u.quiz.filter(q => !lockedQ(q)).map(q => q.id);
const lockCount = u => u.quiz.filter(q => lockedQ(q)).length;
const DAY = 86400000;
const ADMIN = 'kyj5705@gmail.com';

const $ = (s, r) => (r || document).querySelector(s);
/* 받침에 맞춰 조사를 고른다 — 'Ⅱ장은' / '특강 A는' */
function eun(w) {
  const c = String(w || '').trim().slice(-1);
  if (!c) return '은';
  const code = c.charCodeAt(0);
  if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 ? '은' : '는';
  if (/[A-Za-z]/.test(c)) return '는';
  return '은';
}
const app = $('#app');

/* ── 저장소 ─────────────────────────────────────────────── */
const KEY = 'history.v1.';
const store = {
  get(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
};
let data = store.get('data', null) || { v: 1, fontScale: 1, theme: 'light', read: {}, q: {}, weeks: {} };
data.read = data.read || {}; data.q = data.q || {}; data.weeks = data.weeks || {};
let applyingRemote = false;

function save(patch) {
  store.set('data', data);
  if (!applyingRemote && window.__hisPush) window.__hisPush(patch);
}
/* sera-auth.js 가 부르는 다리 */
let cloudPushFn = null;
window.SeraHis = {
  get data() { return data; },
  cloudPush(fn) { cloudPushFn = fn; window.__hisPush = fn; },
  pushAll() { if (cloudPushFn) cloudPushFn({ all: true }); },
  adopt(remote) {
    applyingRemote = true;
    try {
      ['read', 'q', 'weeks'].forEach(k => {
        const r = remote[k] || {}, mine = data[k] || {};
        Object.keys(r).forEach(id => {
          const a = mine[id], b = r[id];
          if (k === 'read') { if (!a || (b && b > a)) mine[id] = b; }
          else if (k === 'weeks') { if (b) mine[id] = b; }
          else { if (!a || ((b.t || 0) > (a.t || 0))) mine[id] = b; }
        });
        data[k] = mine;
      });
      if (remote.fontScale) data.fontScale = data.fontScale || remote.fontScale;
      if (remote.theme && !store.get('themeSet', false)) data.theme = remote.theme;
    } finally { applyingRemote = false; }
    store.set('data', data);
    applyTheme();
    render();
  }
};

/* ── 작은 도구 ───────────────────────────────────────────── */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const CIRC = ['①', '②', '③', '④', '⑤'];
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2200);
}
function todayKey(d) { const x = d || new Date(); return x.getTime(); }
function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return (d.getMonth() + 1) + '/' + d.getDate();
}
function remain(ts, now) {
  const d = Math.ceil((ts - now) / DAY);
  if (d <= 0) return '오늘';
  return d + '일 뒤';
}
function sheet(title, html, after) {
  const el = $('#sheet');
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  el.classList.add('open');
  document.body.style.overflow = 'hidden';
  if (after) after($('#sheetBody'));
}
function closeSheet() {
  $('#sheet').classList.remove('open');
  document.body.style.overflow = '';
}
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* ── 테마·글씨 크기 ──────────────────────────────────────── */
function applyTheme() {
  const root = document.documentElement;
  const mode = data.theme === 'dark' ? 'dark' : 'light';
  root.setAttribute('data-mode', mode);
  root.setAttribute('data-scale', String(data.fontScale || 1));
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#101a16' : '#1f5c4a');
}
$('#btnFont').addEventListener('click', () => {
  data.fontScale = (data.fontScale || 1) % 4 + 1;
  store.set('data', data);
  applyTheme();
  toast(['보통', '조금 크게', '크게', '아주 크게'][data.fontScale - 1] + ' 글씨');
  save({ fontScale: data.fontScale });
});
$('#btnMode').addEventListener('click', () => {
  data.theme = data.theme === 'dark' ? 'light' : 'dark';
  store.set('data', data); store.set('themeSet', true);
  applyTheme();
  save({ theme: data.theme });
  render();
});

/* ── 진도·복습 계산 ──────────────────────────────────────── */
function qstate(id) { return data.q[id] || null; }
function solvedCount(ids) { return (ids || ALLQ.map(q => q.id)).filter(id => data.q[id]).length; }
function noteIds(now) {
  const t = now || Date.now();
  return ALLQ.filter(q => {
    const s = data.q[q.id];
    if (!s) return false;
    return s.ok === 0 || (s.r3 && t < s.r3) || (s.r7 && t < s.r7) || s.rep === 1 && s.ok === 1 && s.r7;
  }).map(q => q.id);
}
function dueIds(now) {
  const t = now || Date.now();
  return ALLQ.filter(q => {
    const s = data.q[q.id];
    if (!s) return false;
    return (s.r3 && t >= s.r3) || (s.r7 && t >= s.r7);
  }).map(q => q.id);
}
function upcoming(day, now) {
  const t = now || Date.now();
  return ALLQ.filter(q => {
    const s = data.q[q.id];
    if (!s) return false;
    const at = day === 3 ? s.r3 : s.r7;
    return at && at > t;
  }).length;
}
function wrongCount() {
  return ALLQ.filter(q => { const s = data.q[q.id]; return s && s.ok === 0; }).length;
}
function unitRead(u) {
  const total = u.sections.length;
  const done = u.sections.filter(s => data.read[s.id]).length;
  return { done, total, all: total > 0 && done === total };
}
function weekProgress(step) {
  const rows = D.roadmap[step] || [];
  const ids = [];
  rows.forEach(r => r.units.forEach(x => { if (U[x.id] && U[x.id].kind === 'chapter') ids.push(x.id); }));
  const done = ids.filter(id => unitRead(U[id]).all).length;
  return { done, total: ids.length };
}
function tlCount(u) {
  if (!u || u.kind !== 'chapter' || !D.timeline) return 0;
  return D.timeline.filter(r => r.ch === u.label[0]).length;
}
function quizStat(unitId) {
  const qs = U[unitId].quiz;
  const solved = qs.filter(q => data.q[q.id]).length;
  const ok = qs.filter(q => { const s = data.q[q.id]; return s && s.ok === 1; }).length;
  return { solved, ok, total: qs.length };
}
function record(qid, choice, ok) {
  const now = todayKey();
  const s = data.q[qid] || {};
  s.a = choice; s.n = (s.n || 0) + 1; s.t = now;
  if (!ok) {
    s.ok = 0; s.rep = 0; s.r3 = now + 3 * DAY; s.r7 = 0;
  } else {
    const wasDue = (s.r3 && now >= s.r3) || (s.r7 && now >= s.r7);
    if (s.r7 && now >= s.r7) { s.rep = 2; s.r3 = 0; s.r7 = 0; }
    else if (s.r3 && now >= s.r3) { s.rep = 1; s.r3 = 0; s.r7 = now + 7 * DAY; }
    else if (!s.r3 && !s.r7) { s.rep = (s.rep || 0) + 1; }
    s.ok = 1;
    if (wasDue) s.reviewedAt = now;
  }
  data.q[qid] = s;
  save({ q: { [qid]: s } });
  return s;
}

/* ── 라우팅 ─────────────────────────────────────────────── */
const TITLES = { learn: '학습', quiz: '실전 문제', timeline: '연표', review: '오답·복습', road: '로드맵', auth: '책 소개', mock: '모의고사', mockrun: '모의고사 응시', mockres: '모의고사 결과' };
let route = { name: 'home' };

function parseHash() {
  const h = (location.hash || '').replace(/^#\/?/, '');
  const p = h.split('/').filter(Boolean).map(decodeURIComponent);
  if (!p.length) return { name: 'home' };
  if (p[0] === 'unit') return { name: 'unit', id: p[1] };
  if (p[0] === 'sec') return { name: 'sec', id: p[1] };
  if (p[0] === 'quiz') return { name: 'quiz' };
  if (p[0] === 'timeline') return { name: 'timeline', ch: p[1] || '' };
  if (p[0] === 'run') return { name: 'run', unit: p[1], q: p[2] || '' };
  if (p[0] === 'review') return { name: 'review' };
  if (p[0] === 'road') return { name: 'road' };
  if (p[0] === 'auth') return { name: 'auth' };
  if (p[0] === 'mock') return { name: p[1] === 'run' ? 'mockrun' : (p[1] === 'result' ? 'mockres' : 'mock') };
  return { name: 'home' };
}
function go(hash, replace) {
  if (replace) history.replaceState(null, '', hash);
  else location.hash = hash;
  if (replace) render();
}
function tabOf(r) {
  if (r.name === 'auth') return 'auth';
  if (r.name === 'quiz' || r.name === 'run' || r.name === 'review' || r.name === 'mock' || r.name === 'mockrun' || r.name === 'mockres') return 'quiz';
  return 'learn';
}
window.addEventListener('hashchange', () => render());

/* ── 공통 조각 ──────────────────────────────────────────── */
function lockBadge(u) { return ''; }
function weekLabel(u) {
  const f = (a, b) => (b && b > a ? `${a}~${b}주차` : (a ? `${a}주차` : ''));
  const a = f(u.w8, u.w8e), b = f(u.w12, u.w12e);
  const parts = [];
  if (a) parts.push('8주 ' + a);
  if (b) parts.push('12주 ' + b);
  return parts.join(' · ');
}
function sectionsHTML(u) {
  return u.sections.map(s => {
    const done = !!data.read[s.id];
    return `<button class="secitem${done ? ' read' : ''}" type="button" data-go="#/sec/${s.id}">
      <span class="bdg">${esc(s.badge || '·')}</span>
      <span class="t">${esc(s.title)}</span>
      <span class="ck" aria-hidden="true">${done ? '✓' : ''}</span>
    </button>`;
  }).join('');
}

function unitRow(u) {
  const r = unitRead(u);
  const st = quizStat(u.id);
  const locked = !u.free && !isOpen();
  const sub = locked ? '인증 후'
    : `${r.done}/${r.total}절 · ${st.solved}/${st.total}문항${st.solved ? ` · 정답률 ${Math.round(st.ok / st.solved * 100)}%` : ''}`;
  return `<button class="unit${u.free ? ' free' : ''}" type="button" data-go="#/unit/${u.id}">
    <span class="no">${esc(u.label).replace('특강 ', '특강<br>').replace('부록 ', '부록<br>')}</span>
    <span class="bd">
      <span class="t">${esc(u.title)}</span>
      <span class="s">${sub}</span>
    </span>
    <span class="arw" aria-hidden="true">${locked ? '🔒' : '›'}</span>
  </button>`;
}

/* ── 화면: 홈(학습) ─────────────────────────────────────── */
function viewHome() {
  const solved = solvedCount();
  const last = store.get('last', null);
  const lastU = last && U[last.unit] ? U[last.unit] : null;
  const due = dueIds().length;
  const chapters = UNITS.filter(u => u.kind === 'chapter');
  const specials = UNITS.filter(u => u.kind === 'special');
  const others = UNITS.filter(u => u.kind !== 'chapter' && u.kind !== 'special');
  return `
  <div class="card homebar">
    <span class="hstat">푼 문항 <b>${solved}</b>/${TOTALN}</span>
    ${due ? `<span class="hstat due">복습 ${due}</span>` : ''}
    <span class="sp"></span>
    ${lastU ? `<button class="btn sm ghost" type="button" data-go="#/sec/${last.sec}">이어서 읽기 ›</button>` : ''}
  </div>
  <div class="h2">단원</div>
  ${chapters.map(unitRow).join('')}
  ${specials.length ? `<div class="h2" style="margin-top:1rem">특강</div>${specials.map(unitRow).join('')}` : ''}
  ${others.length ? `<div class="h2" style="margin-top:1rem">부록</div>${others.map(unitRow).join('')}` : ''}
  <button class="linkrow" type="button" data-go="#/timeline"><span>연표 ${D.stats.timeline}행</span><span class="d">›</span></button>
  <button class="linkrow" type="button" data-go="#/road"><span>8주·12주 로드맵</span><span class="d">›</span></button>
  <p class="foot">네트워크와 서버 사정으로 일시적으로 사용이 제한될 수 있습니다 · <a href="mailto:kyj5705@gmail.com">문의</a></p>`;
}

/* ── 화면: 단원 ─────────────────────────────────────────── */
function viewUnit(id) {
  const u = U[id];
  if (!u) return `<div class="empty">단원을 찾을 수 없습니다.</div>`;
  const locked = !u.free && !isOpen();
  const r = unitRead(u);
  const st = quizStat(u.id);
  const head = `
  <div class="card">
    <div class="row"><span class="badge">${esc(u.label)}</span><span class="sp"></span>
      <span class="tiny">${locked ? '🔒 인증 후' : `읽은 절 ${r.done}/${r.total}`}</span></div>
    <h2 style="font-size:1.18rem;margin:.4rem 0 0;letter-spacing:-.02em">${esc(u.title)}</h2>
    ${u.goals && u.goals.length ? `<details style="margin-top:.4rem">
      <summary style="font-size:.82rem;font-weight:700;color:var(--accent);cursor:pointer">이 장의 목표 ${u.goals.length}</summary>
      <ol style="margin:.4rem 0 0 1.1rem;font-size:.86rem;line-height:1.7">${u.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ol>
    </details>` : ''}
  </div>`;

  if (locked) {
    return head + `
    <div class="card" style="margin-top:.7rem">
      <p class="muted" style="font-size:.9rem">책을 구입한 독자에게 열립니다. Ⅰ장과 연표는 무료입니다.</p>
      <button class="btn block" style="margin-top:.6rem" type="button" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증'}</button>
      <button class="btn ghost block sm" style="margin-top:.4rem" type="button" data-go="#/unit/ch1">Ⅰ장 무료로 보기</button>
    </div>`;
  }

  return head + `
  <div class="card" style="margin-top:.7rem">${sectionsHTML(u)}
  </div>
  ${tlCount(u) ? `<div class="card" style="margin-top:.7rem">
    <div class="row"><div class="sp"><b style="font-size:.92rem">이 장의 연표 ${tlCount(u)}행</b>
      <p class="tiny" style="margin-top:.15rem">책의 연표에서 이 장에 해당하는 사건만 모았습니다.</p></div>
      <button class="btn sm ghost" type="button" data-go="#/timeline/${esc(u.label[0])}">보기</button></div>
  </div>` : ''}
  <div class="card" style="margin-top:.7rem">
    <div class="row">
      <div class="sp"><b style="font-size:.92rem">실전 ${u.quiz.length}문항</b>
        <p class="tiny" style="margin-top:.15rem">푼 문항 ${st.solved}/${st.total}${st.solved ? ` · 정답률 ${Math.round(st.ok / st.solved * 100)}%` : ''}${lockCount(u) ? ` · ${lockCount(u)}문항 인증 후` : ''}</p></div>
      <button class="btn sm" type="button" data-go="#/run/${u.id}">${st.solved ? '이어서' : '시작'}</button>
    </div>
    <div class="meter" style="margin-top:.5rem"><i style="width:${Math.round(st.solved / st.total * 100)}%"></i></div>
  </div>`;
}

/* ── 화면: 절 본문 ──────────────────────────────────────── */
function findSec(sid) {
  for (const u of UNITS) {
    const i = u.sections.findIndex(s => s.id === sid);
    if (i >= 0) return { u, s: u.sections[i], i };
  }
  return null;
}
function viewSec(sid) {
  const f = findSec(sid);
  if (!f) return `<div class="empty">찾을 수 없는 절입니다.</div>`;
  const { u, s, i } = f;
  if (!u.free && !isOpen()) {
    return `<div class="card"><div class="h2"><span class="n">🔒</span>${esc(u.label)}${eun(u.label)} 인증 후 열립니다</div>
      <p class="muted" style="font-size:.9rem">책을 구입하신 독자에게 열리는 절입니다. Ⅰ장은 무료로 보실 수 있습니다.</p>
      <div class="row" style="margin-top:.7rem"><button class="btn" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button>
      <button class="btn ghost" data-go="#/unit/ch1">Ⅰ장 무료 체험</button></div></div>`;
  }
  const prev = u.sections[i - 1], next = u.sections[i + 1];
  const done = !!data.read[s.id];
  store.set('last', { unit: u.id, sec: s.id, title: s.title, at: Date.now() });
  return `
  <div class="sec-head">
    <span class="bg">${esc(u.label)} · ${esc(s.badge || '')}</span>
    <h2>${esc(s.title)}</h2>
    ${s.code ? `<div class="cd">${esc(s.code)}</div>` : ''}
  </div>
  <article class="book">${s.html}</article>
  <div class="card" style="margin-top:1rem">
    <button class="btn ${done ? 'ghost' : ''} block" type="button" id="btnRead" data-sid="${s.id}">
      ${done ? '✓ 학습 완료 표시됨 — 다시 누르면 해제' : '이 절 학습 완료로 표시'}</button>
  </div>
  <div class="sec-nav">
    ${prev ? `<button class="btn ghost" type="button" data-go="#/sec/${prev.id}">‹ ${esc(prev.title.slice(0, 12))}</button>` : `<button class="btn ghost" type="button" data-go="#/unit/${u.id}">‹ 단원</button>`}
    ${next ? `<button class="btn" type="button" data-go="#/sec/${next.id}">${esc(next.title.slice(0, 12))} ›</button>` : `<button class="btn" type="button" data-go="#/run/${u.id}">실전 ${u.quiz.length}문항 ›</button>`}
  </div>
`;
}

/* ── 화면: 문제 목록 ────────────────────────────────────── */
function viewQuizList() {
  const solved = solvedCount();
  const ok = ALLQ.filter(q => data.q[q.id] && data.q[q.id].ok === 1).length;
  const wrong = wrongCount();
  const due = dueIds().length;
  const rows = UNITS.map(u => {
    const st = quizStat(u.id);
    const locked = !u.free && !isOpen();
    return `<button class="secitem" type="button" data-go="${locked ? '#/unit/' + u.id : '#/run/' + u.id}">
      <span class="bdg">${esc(u.label.replace('특강 ', '').replace('부록 ', ''))}</span>
      <span class="t">${esc(u.title)}</span>
      <span class="tiny">${locked ? '🔒' : `${st.solved}/${st.total}`}</span>
    </button>`;
  }).join('');
  return `
  ${mockHomeCard(0)}
  <div class="card" style="margin-top:.7rem">
    <div class="stat">
      <div><b>${solved}</b><span>푼 문항 / ${TOTALN}</span></div>
      <div><b>${ok}</b><span>맞힌 문항</span></div>
      <div><b>${wrong}</b><span>오답</span></div>
    </div>
    <div class="meter" style="margin-top:.6rem"><i style="width:${Math.round(solved / TOTALN * 100)}%"></i></div>
    <div class="row" style="margin-top:.65rem">
      <button class="btn sm" type="button" id="btnQuick">3문항 빠르게</button>
      <button class="btn sm ghost" type="button" data-go="#/review">오답·복습${due ? ` ${due}` : ''}</button>
    </div>
  </div>
  <div class="h2" style="margin-top:1rem">단원별 문제</div>
  <div class="card">${rows}</div>`;
}

/* ── 화면: 연표 247행 ─────────────────────────────────────── */
const TL_CH = ['공통', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ'];
let tlKind = '전체';

function tlRows(ch) {
  return (D.timeline || []).filter(r => (!ch || r.ch === ch) &&
    (tlKind === '전체' || r.kind === tlKind || r.ch === '공통'));
}

function viewTimeline(ch) {
  const rows = tlRows(ch);
  const all = D.timeline || [];
  const cur = ch || '';
  const countOf = c => all.filter(r => r.ch === c).length;
  const chip = (val, label, cnt) => `<button class="chip" type="button" data-tlch="${val}" aria-pressed="${cur === val}">${label}${cnt != null ? ` ${cnt}` : ''}</button>`;
  const body = rows.map(r => `<li class="tlrow">
      <span class="ty">${esc(r.year)}</span>
      <span class="tb"><b>${esc(r.event)}</b>${r.when || r.memo ? `<span class="tm">${esc([r.when, r.memo].filter(Boolean).join(' · '))}</span>` : ''}</span>
      <span class="tk ${r.kind === '한국사' ? 'kr' : (r.kind === '세계사' ? 'ws' : '')}">${esc(r.kind)}</span>
    </li>`).join('');
  return `
  <div class="card">
    <div class="h2"><span class="n">연표</span>${cur ? esc(cur) + ' 연표' : '세계사·한국사 한 축'} ${rows.length}행</div>
    <p class="tiny" style="margin-top:.2rem">책의 연표 ${all.length}행을 그대로 옮겼습니다. 장을 고르면 그 장의 사건만 봅니다. 기준일 ${esc(D.book.asof || '')}.</p>
    <p class="tiny" style="margin-top:.6rem;font-weight:800;color:var(--accent)">장으로 고르기</p>
    <div class="row" style="margin-top:.25rem">
      ${(cur ? ['', ...TL_CH] : TL_CH).map(c => chip(c, c ? (c === '공통' ? '공통' : c + '장') : '전체', c ? countOf(c) : all.length)).join('')}
    </div>
    <p class="tiny" style="margin-top:.6rem;font-weight:800;color:var(--accent)">세계사·한국사로 고르기</p>
    <div class="row" style="margin-top:.25rem">
      ${['전체', '세계사', '한국사'].map(k => `<button class="chip" type="button" data-tlkind="${k}" aria-pressed="${tlKind === k}">${k}</button>`).join('')}
    </div>
  </div>
  <div class="card" style="margin-top:.7rem">
    ${body ? `<ul class="tllist">${body}</ul>` : `<div class="empty">이 조건의 연표가 없습니다.</div>`}
  </div>
  <p class="foot">연표 읽기 — 왼쪽이 이르고 오른쪽이 늦습니다. 기원전은 숫자가 클수록 이릅니다.<br>공통 행은 이 책의 기준일·교육과정처럼 시대와 무관한 항목입니다.</p>`;
}

/* ── 화면: 문제 풀이 ────────────────────────────────────── */
let run = null;   // {ids:[], idx, unit, from}
function viewRun(r) {
  const target = (r.q && Q[r.q]) ? Q[r.q].unit : r.unit;   // '#/run/q/<qid>' 이면 그 문항의 단원
  if (!run || target !== run.unit || (r.q && !run.ids.includes(r.q))) {
    if (r.q && Q[r.q]) {
      const qu = U[Q[r.q].unit];
      if (lockedQ(Q[r.q]) || (qu && !qu.free && !isOpen())) return lockedCard(Q[r.q].unit, 1);
      run = { ids: [r.q], idx: 0, unit: Q[r.q].unit, single: true };
    } else if (U[r.unit]) {
      const u = U[r.unit];
      if (!u.free && !isOpen()) return lockedCard(u.id, u.quiz.length);
      const ids = openIds(u);
      const resume = ids.filter(id => data.q[id]).length;
      run = { ids, idx: resume < ids.length ? resume : 0, unit: u.id, locked: lockCount(u) };
    } else return `<div class="empty">문항을 찾을 수 없습니다.</div>`;
  }
  const cur = Q[run.ids[run.idx]];
  if (!cur) return resultCard();
  return questionCard(cur, run.idx, run.ids.length);
}

function lockedCard(unitId, n) {
  const u = U[unitId] || {};
  return `<div class="card"><div class="h2"><span class="n">🔒</span>인증 후 풀 수 있습니다</div>
    <p class="muted" style="font-size:.9rem">${esc(u.label || '')} ${esc(u.title || '')}의 문항 ${n}개는 책을 구입하고 인증한 독자에게 열립니다.</p>
    <div class="row" style="margin-top:.7rem"><button class="btn" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button>
    <button class="btn ghost" data-go="#/run/ch1">Ⅰ장 무료 체험</button></div></div>`;
}

/* 책의 판정 표기 — 사실 ○ · 오류 × · 정답(이 문항이 고른 보기) */
function jnOf(q, n) { return (q.judge && q.judge[String(n)]) || ''; }
function jnCls(v) { return v === '○' ? 'jn o' : (v === '정답' ? 'jn ans' : 'jn'); }

function questionCard(q, i, n) {
  const s = data.q[q.id];
  const answered = !!s && s.a != null && s.t != null;
  const u = U[q.unit];
  const sel = answered ? s.a : 0;
  const show = answered;
  const srcBadge = '<span class="badge">책 수록</span>' + (q.code ? `<span class="badge gold">${esc(q.code)}</span>` : '<span class="badge gold">특강 C 자료 해석</span>');
  return `
  <div class="qbar">
    <span class="n">${esc(u.label)} ${i + 1}/${n}</span>
    <div class="meter" style="flex:1"><i style="width:${Math.round((i) / n * 100)}%"></i></div>
    <button class="chip" type="button" data-go="#/unit/${u.id}">단원</button>
  </div>
  <div class="card">
    <div class="qmeta">
      <span class="badge">${q.no}번</span>
      ${srcBadge}
      ${q.target ? `<span class="tiny">${esc(q.target)}</span>` : ''}
    </div>
    ${q.stemHtml ? `<div class="qstem">${q.stemHtml}</div>` : `<p class="qstem">${esc(q.stem).replace(/\n/g, '<br>')}</p>`}
    ${q.choices.map((c, k) => {
      const no = k + 1;
      let cls = 'choice';
      if (show) {
        if (no === q.answer) cls += ' right';
        else if (no === sel) cls += ' wrong';
      }
      const jv = jnOf(q, no);
      const why = show && no !== q.answer && q.why && q.why[String(no)]
        ? `<span class="why"><b class="${jnCls(jv)}">${esc(jv)}</b> ${esc(q.why[String(no)])}</span>` : '';
      return `<button class="${cls}" type="button" ${show ? 'disabled' : ''} data-pick="${no}" data-qid="${q.id}">
        <span class="cn">${CIRC[k]}</span><span style="flex:1">${esc(c)}${why}</span></button>`;
    }).join('')}
    ${show ? verdictBlock(q, s) : ''}
  </div>
  ${show ? `<div class="row" style="margin-top:.8rem">
    ${i + 1 < n ? `<button class="btn block" type="button" data-next="1">다음 문항 ›</button>`
      : `<button class="btn block" type="button" data-next="1">결과 보기 ›</button>`}
  </div>` : `<p class="tiny" style="text-align:center;margin-top:.8rem">보기를 고르면 바로 채점됩니다.</p>`}`;
}

function verdictBlock(q, s) {
  const ok = s.ok === 1;
  const jn = n => (q.judge && q.judge[String(n)]) || '';
  const rows = q.choices.map((c, k) => {
    const n = k + 1;
    const j = jn(n);
    const t = n === q.answer ? (j === '정답' ? '' : '이 보기가 정답입니다.') : esc((q.why && q.why[String(n)]) || '');
    return `<div class="w${j === '○' ? ' o' : ''}${n === q.answer ? ' a' : ''}">
      <b>${CIRC[k]}</b><span><b class="${jnCls(j)}">${esc(j)}</b> ${t}</span></div>`;
  }).join('');
  return `
  <div class="verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ 맞았습니다' : `✕ 아쉽습니다 — 정답은 ${CIRC[q.answer - 1]}`}</div>
  <div class="sol">
    <h3>정답 근거</h3>
    <div class="txt">${esc(q.solution)}</div>
    <p class="tiny" style="margin-top:.6rem">${ok ? (s.r7 ? `7일 뒤(${fmtDate(s.r7)})에 한 번 더 만납니다.` : (s.r3 ? `3일 뒤(${fmtDate(s.r3)})에 다시 확인합니다.` : '맞힌 문항으로 기록했습니다.')) : `오답 노트에 담고 3일 뒤(${fmtDate(s.r3)}) 다시 냅니다.`}</p>
    ${(q.back || q.backId) ? `<p class="tiny" style="margin-top:.3rem">되돌아갈 곳 — ${q.backId ? `<a href="#/sec/${q.backId}">${esc(q.back || '이 장의 개념')}</a>` : esc(q.back || '')}</p>` : ''}
  </div>
  <div class="sol" style="margin-top:.6rem">
    <h3>보기별 판정 — 이 판정이 곧 점수입니다</h3>
    <div class="whylist">${rows}</div>
    <p class="tiny" style="margin-top:.55rem"><b>○</b>는 서술이 사실과 맞지만 이 문항의 답이 아니라는 뜻, <b>×</b>는 서술 자체가 틀렸다는 뜻입니다. <b class="jn ans">정답</b> 표시는 이 문항이 고른 보기입니다.</p>
  </div>`;
}

function resultCard() {
  const ids = run.ids;
  const ok = ids.filter(id => data.q[id] && data.q[id].ok === 1).length;
  const unit = U[run.unit];
  const pct = Math.round(ok / ids.length * 100);
  return `
  <div class="card" style="text-align:center">
    <div class="h2" style="justify-content:center"><span class="n">결과</span>${esc(unit.label)} ${esc(unit.title)}</div>
    <p style="font-size:2rem;font-weight:800;color:var(--accent);line-height:1.2;margin:.4rem 0">${ok} / ${ids.length}</p>
    <p class="muted">${pct >= 80 ? '아주 좋습니다. 다음 장으로 넘어가세요.' : pct >= 60 ? '절반은 넘었습니다. 틀린 문항의 해설을 한 번 더 읽어 보세요.' : '틀린 문항의 ‘되돌아갈 곳’을 따라 개념으로 돌아가 보세요.'}</p>
    <div class="meter" style="margin:.8rem 0"><i style="width:${pct}%"></i></div>
    ${run.locked ? `<div class="card" style="background:var(--gold-soft);border-color:transparent;text-align:left;margin:.2rem 0 .7rem">
      <p class="tiny"><b>이 단원에는 인증 후 열리는 문항이 ${run.locked}개 더 있습니다.</b> ${AUTH.channel === 'play' ? '전체 잠금 해제를 구매하면' : '정품 인증을 하면'} 132문항 전체를 풀 수 있습니다.</p>
      <button class="btn sm gold" style="margin-top:.45rem" type="button" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button>
    </div>` : ''}
    <div class="row" style="justify-content:center">
      <button class="btn sm" type="button" data-go="#/run/${run.unit}">다시 풀기</button>
      <button class="btn sm ghost" type="button" data-go="#/review">오답 복습</button>
      <button class="btn sm ghost" type="button" data-go="#/unit/${run.unit}">단원으로</button>
    </div>
  </div>`;
}

/* ── 화면: 복습·오답 ────────────────────────────────────── */
function reviewLocked() {
  const solved = solvedCount();
  return `
  <div class="card">
    <div class="stat">
      <div><b>${solved}</b><span>푼 문항 / ${TOTALN}</span></div>
      <div><b>${wrongCount()}</b><span>오답</span></div>
      <div><b>${Math.round(solved / TOTALN * 100)}%</b><span>진도</span></div>
    </div>
  </div>
  <div class="card" style="margin-top:.7rem">
    <p class="muted" style="font-size:.9rem">오답 노트와 3일·7일 복습은 정품 인증 후 열립니다. Ⅰ장 문항은 지금도 풀 수 있습니다.</p>
    <button class="btn block" style="margin-top:.55rem" type="button" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증'}</button>
    <button class="btn ghost block sm" style="margin-top:.4rem" type="button" data-go="#/run/ch1">Ⅰ장 무료로 풀기</button>
  </div>`;
}

function viewReview() {
  if (!isOpen()) return reviewLocked();
  const now = Date.now();
  const solved = solvedCount();
  const ok = ALLQ.filter(q => data.q[q.id] && data.q[q.id].ok === 1).length;
  const due = dueIds(now);
  const notes = noteIds(now);
  const noteRows = notes.map(id => {
    const q = Q[id], s = data.q[id];
    const when = s.r7 && now < s.r7 ? `7일 복습 ${fmtDate(s.r7)}` : (s.r3 && now < s.r3 ? `3일 복습 ${fmtDate(s.r3)}` : '오늘 복습');
    return `<button class="list-row" type="button" data-go="#/run/q/${id}">
      <span class="t">${esc(U[q.unit].label)} ${q.no}번 — ${esc(q.stem.slice(0, 30))}${q.stem.length > 30 ? '…' : ''}</span>
      <span class="d">${when}</span></button>`;
  }).join('');
  return `
  <div class="card">
    <div class="stat">
      <div><b>${solved}</b><span>푼 문항 / ${TOTALN}</span></div>
      <div><b>${Math.round(ok / TOTALN * 100)}%</b><span>맞힌 비율</span></div>
      <div><b>${wrongCount()}</b><span>오답</span></div>
    </div>
    <div class="meter" style="margin-top:.6rem"><i style="width:${Math.round(solved / TOTALN * 100)}%"></i></div>
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="row"><b>오늘 복습 ${due.length}개</b><span class="sp"></span>
      <span class="tiny">3일 뒤 ${upcoming(3, now)} · 7일 뒤 ${upcoming(7, now)}</span></div>
    ${due.length
      ? `<button class="btn block" style="margin-top:.55rem" type="button" id="btnDue">오늘 복습 시작 (${due.length})</button>`
      : `<p class="tiny" style="margin-top:.35rem">오늘 복습할 문항이 없습니다.</p>`}
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="h2">오답 노트</div>
    ${noteRows || `<div class="empty">아직 오답이 없습니다.</div>`}
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="row"><span class="tiny">기록은 이 기기에만 저장됩니다.</span><span class="sp"></span>
      <button class="btn sm ghost" type="button" id="btnReset">기록 지우기</button></div>
  </div>`;
}

/* ── 화면: 로드맵 ───────────────────────────────────────── */
let roadStep = 'w8';
function weekRow(r, base) {
  const key = roadStep + '-' + r.week;
  const done = !!data.weeks[key];
  return `<div class="week">
    <div class="w">${r.week}주<small>${base}</small></div>
    <div class="bd"><ul>${r.units.map(x => `<li><button type="button" data-go="#/unit/${x.id}">${esc(x.label)} ${esc(x.title)}${''}</button></li>`).join('')}</ul></div>
    <div class="ck"><button type="button" data-week="${key}" aria-pressed="${done}" aria-label="${r.week}주 완료">✓</button></div>
  </div>`;
}
function viewRoad() {
  const all = D.roadmap[roadStep] || [];
  const coreMax = roadStep === 'w8' ? 8 : 12;
  const core = all.filter(r => r.week <= coreMax);
  const extra = all.filter(r => r.week > coreMax);
  const base = roadStep === 'w8' ? '8주' : '12주';
  const doneN = core.filter(r => data.weeks[roadStep + '-' + r.week]).length;
  return `
  <div class="card">
    <div class="row"><b>${base} 코스</b><span class="sp"></span><span class="tiny">완주 ${doneN}/${coreMax}주</span></div>
    <div class="row" style="margin-top:.5rem">
      <button class="chip" type="button" data-step="w8" aria-pressed="${roadStep === 'w8'}">8주</button>
      <button class="chip" type="button" data-step="w12" aria-pressed="${roadStep === 'w12'}">12주</button>
    </div>
    <div class="meter" style="margin-top:.5rem"><i style="width:${Math.round(doneN / coreMax * 100)}%"></i></div>
  </div>
  <div class="card" style="margin-top:.7rem">
    ${core.map(r => weekRow(r, base)).join('')}
    ${extra.length ? `<p class="grouplab">${base} 뒤 선택</p>` + extra.map(r => weekRow(r, base)).join('') : ''}
  </div>`;
}

/* ── 화면: 책 소개 ──────────────────────────────────────── */
const ERR = {
  'auth/popup-closed-by-user': '로그인 창을 닫으셨습니다. 다시 시도해 주세요.',
  'auth/cancelled-popup-request': '로그인 창이 취소되었습니다. 다시 시도해 주세요.',
  'auth/popup-blocked': '브라우저가 로그인 창을 막았습니다. 한 번 더 눌러 주세요.',
  'auth/disallowed-useragent': '카카오톡·인스타그램 같은 앱 안에서는 구글 로그인이 막혀 있습니다. 오른쪽 위 ⋯ 메뉴에서 "다른 브라우저로 열기"를 눌러 크롬·사파리에서 다시 시도해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/unauthorized-domain': '이 주소에서는 로그인이 아직 허용되지 않았습니다.',
  'auth/operation-not-allowed': '구글 로그인 설정이 완료되지 않았습니다.',
  'permission-denied': '보안 규칙 때문에 저장이 막혔습니다. 잠시 뒤 다시 시도해 주세요.',
  unavailable: '지금은 서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
  sdk: '인증 서버를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'
};
const errText = c => ERR[c] || '문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';

let myReqs = null, adminData = null, busyFlag = false;

/* ── 화면: 책 소개 — 로그인·인증 없이 모든 단원이 열려 있다 ────────── */

/* ── Play 채널 결제 카드 (웹 채널에는 표시하지 않음, 코드 입력 UI 없음) ── */
function payCard() {
  const s = AUTH;
  const price = s.iapPrice || '₩9,900';
  if (s.iapOwned) return `
  <div class="card" style="margin-top:.7rem">
    <div class="h2">전체 잠금 해제 완료</div>
    <p class="tiny" style="line-height:1.7">구매가 확인되어 모든 장과 특강을 이용할 수 있습니다. 구매는 Google 계정에 연결되어, 기기를 바꾸거나 다시 설치해도 같은 계정이면 자동으로 복원됩니다.</p>
    <p class="tiny" style="margin-top:.4rem;line-height:1.7">네트워크와 서버 사정으로 일시적으로 사용이 제한될 수 있습니다. 이미 결제·인증을 마친 기기에서는 저장된 확인 기록으로 계속 이용할 수 있으며, 새 기기에서는 다시 확인이 필요할 수 있습니다.</p>
  </div>`;
  return `
  <div class="card" style="margin-top:.7rem">
    <div class="h2">전체 잠금 해제</div>
    <p class="tiny" style="line-height:1.7">첫 장은 무료로 볼 수 있어요. 나머지 장과 특강은 전체 잠금 해제(${price}, 1회 결제)를 구매하면 모두 열립니다.</p>
    ${s.buyError ? `<p class="tiny" style="color:var(--no);margin-top:.4rem" role="alert">${esc(s.buyError)}</p>` : ''}
    <button class="btn block" style="margin-top:.6rem" type="button" id="btnIapBuy" ${s.buyBusy ? 'disabled' : ''}>${s.buyBusy ? '결제 진행 중…' : '전체 잠금 해제 ' + price}</button>
    <button class="btn block ghost" style="margin-top:.5rem" type="button" id="btnIapRestore" ${s.buyBusy ? 'disabled' : ''}>이미 구매했어요 — 구매 복원</button>
    ${s.user ? `<p class="tiny" style="margin-top:.5rem">${esc(s.user.email || '')} 계정으로 로그인됨 — 구매 기록이 이 계정에 남습니다.</p>`
             : `<button class="btn block ghost sm" style="margin-top:.5rem" type="button" id="btnIapLogin">Google 로그인하고 구매 기록 남기기 (선택)</button>`}
    <p class="tiny" style="margin-top:.5rem;line-height:1.7">결제는 Google Play를 통해 처리됩니다. 구매는 Google 계정에 연결되어, 기기를 바꾸거나 다시 설치해도 같은 계정이면 자동으로 복원됩니다.</p>
    <p class="tiny" style="margin-top:.4rem;line-height:1.7">네트워크와 서버 사정으로 일시적으로 사용이 제한될 수 있습니다. 이미 결제·인증을 마친 기기에서는 저장된 확인 기록으로 계속 이용할 수 있으며, 새 기기에서는 다시 확인이 필요할 수 있습니다.</p>
  </div>`;
}

function viewAuth() {
  const bk = D.book || {};
  const st = D.stats || {};
  const questions = typeof TOTALN === 'number' ? TOTALN : (st.questions || st.quiz || 0);
  const chips = [
    st.sections ? `절 ${st.sections}` : '',
    questions ? `문항 ${questions}` : '',
    st.figures ? `도해 ${st.figures}` : ''
  ].filter(Boolean).map(t => `<span class="badge">${esc(t)}</span>`).join(' ');
  return `${AUTH.channel === 'play' ? payCard() : ''}
  <div class="card" style="margin-top:.7rem">
    <div class="row"><b style="font-size:1rem">${esc(bk.title || '')}</b><span class="sp"></span>
      ${AUTH.channel === 'play' ? (AUTH.iapOwned ? '<span class="badge ok">전체 잠금 해제됨</span>' : '<span class="badge lock">첫 장 무료</span>') : '<span class="badge ok">전체 공개</span>'}</div>
    ${bk.sub ? `<p class="tiny" style="margin-top:.2rem">${esc(bk.sub)}</p>` : ''}
    ${chips ? `<div class="row" style="margin-top:.45rem">${chips}</div>` : ''}
    <div style="height:1px;background:var(--line-2);margin:.7rem 0"></div>
    ${AUTH.channel === 'play' ? '<p style="font-size:.9rem;line-height:1.65">첫 장은 무료로 볼 수 있고, 나머지 장과 특강은 <b>전체 잠금 해제</b>를 구매하면 열립니다. 학습 기록(읽은 절·푼 문항·즐겨찾기)은 이 기기에 저장됩니다.</p>' : '<p style="font-size:.9rem;line-height:1.65">QR만 찍으면 <b>로그인도 인증도 없이</b> 모든 단원의 본문·문항·해설·오답 노트를 그대로 씁니다. 학습 기록(읽은 절·푼 문항·즐겨찾기)은 이 기기에만 저장됩니다.</p>'}
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="h2">책으로 보기</div>
    <p class="tiny">${esc(bk.author || '김용조')} 지음${bk.edition ? ' · ' + esc(bk.edition) : ''}${bk.pages && !String(bk.edition || '').includes('쪽') ? ' · ' + bk.pages + '쪽' : ''}</p>
    <p style="font-size:.88rem;margin-top:.4rem;line-height:1.65">같은 내용을 종이책·전자책으로도 볼 수 있습니다. 판매처와 출간 소식은 세라북스 책 안내 페이지에 모아 두었습니다.</p>
    <a class="btn block" style="margin-top:.6rem" href="https://kyj5705.github.io/sera-books/" target="_blank" rel="noopener">세라북스 책 안내 페이지</a>
    <div style="height:1px;background:var(--line-2);margin:.7rem 0"></div>
    <div class="h2">이용 안내</div>
    <p class="tiny">네트워크와 서버 사정으로 일시적으로 사용이 제한될 수 있습니다. 이미 결제·인증을 마친 기기에서는 저장된 확인 기록으로 계속 이용할 수 있으며, 새 기기에서는 다시 확인이 필요할 수 있습니다.</p>
    <p class="tiny" style="margin-top:.5rem">문의 <a href="mailto:kyj5705@gmail.com">kyj5705@gmail.com</a></p>
  </div>

  <p class="foot">기록은 이 기기(localStorage)에만 저장됩니다. 브라우저 기록을 지우면 학습 기록도 함께 지워집니다.</p>`;
}

/* ── 수능형 실전 모의고사(모듈) ─────────────────────────── */
/* ── 수능형 실전 모의고사 (EBS 연계 · 자료·보기 조합형 20문항) ─────────────
   시험지 화면·제한시간 타이머·OMR·자동 채점·보기별 해설을 이 파일 안에서만 다룬다.
   응시 기록은 이 기기(localStorage)에만 저장한다(Firestore 스키마·규칙은 건드리지 않음).
   ─────────────────────────────────────────────────────────────────────── */
const MK = window.HIS_MOCK;
const MK_ITEMS = (MK && MK.items) || [];
const MK_BY_NO = {};
MK_ITEMS.forEach(q => { MK_BY_NO[q.no] = q; });
const MK_FREE = (MK && MK.freeCount) || 4;
const MK_MIN = (MK && MK.minutes) || 30;
const MK_PMIN = (MK && MK.previewMinutes) || 10;
const mkOpen = () => true;
let mkRun = null;          // { mode, ids:[no], answers:{no:choice}, flags:{no:true}, idx, startedAt, deadline, pausedLeft }
let mkTimer = null;
let mkOnlyWrong = false;    // 결과 화면 '오답만 보기'

function mkFmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
function mkLeft() {
  if (!mkRun) return 0;
  return mkRun.pausedLeft != null ? mkRun.pausedLeft : Math.max(0, mkRun.deadline - Date.now());
}
function mkSaveLive() { store.set('mockLive', mkRun || null); }
function mkStopTimer() { if (mkTimer) { clearInterval(mkTimer); mkTimer = null; } }
function mkStartTimer() {
  mkStopTimer();
  if (!mkRun || mkRun.pausedLeft != null) return;
  const tick = () => {
    const el = document.getElementById('mkTimer');
    if (!el) { mkStopTimer(); return; }
    const left = mkLeft();
    el.textContent = mkFmt(left);
    el.classList.toggle('warn', left <= 5 * 60000);
    if (left <= 0) { mkStopTimer(); mkSubmit(true); }
  };
  tick();
  mkTimer = setInterval(tick, 500);
}
function mkResume() {
  if (mkRun) return mkRun;
  const l = store.get('mockLive', null);
  if (!l || !l.ids || !l.ids.length) return null;
  const left = l.pausedLeft != null ? l.pausedLeft : (l.deadline - Date.now());
  if (left <= 0) { store.set('mockLive', null); return null; }   // 시간이 다 지난 응시는 버린다
  mkRun = l;
  return mkRun;
}
function mkBegin(mode) {
  const ids = MK_ITEMS.filter(q => mode === 'preview' ? q.no <= MK_FREE : true).map(q => q.no);
  if (!ids.length) { toast('모의고사를 시작할 수 없습니다'); return; }
  const live = store.get('mockLive', null);
  if (live && live.ids && live.ids.length) {
    sheet('이어서 풀까요, 새로 시작할까요?', `
      <p class="muted" style="font-size:.9rem">아직 제출하지 않은 응시가 있습니다. 이어서 풀면 남은 시간과 고른 답이 그대로 살아납니다.</p>
      <div class="row" style="margin-top:.8rem">
        <button class="btn ghost" type="button" data-mk-resume="1">이어서 풀기</button>
        <button class="btn" type="button" data-mk-new="${mode}">새로 시작</button>
      </div>`, () => {});
    return;
  }
  mkFresh(mode, ids);
}
function mkFresh(mode, ids) {
  const mins = mode === 'preview' ? MK_PMIN : MK_MIN;
  mkRun = { mode, ids: ids || MK_ITEMS.map(q => q.no), answers: {}, flags: {}, idx: 0,
    startedAt: Date.now(), deadline: Date.now() + mins * 60000, pausedLeft: null };
  mkSaveLive();
  closeSheet();
  go('#/mock/run');
}
function mkGrade(pct) {
  if (pct >= 90) return 1; if (pct >= 80) return 2; if (pct >= 70) return 3;
  if (pct >= 60) return 4; if (pct >= 50) return 5; if (pct >= 40) return 6;
  if (pct >= 30) return 7; if (pct >= 20) return 8; return 9;
}
function mkGradeWord(g) {
  return g <= 2 ? '최상위권 — 고1 진학 전 실전 감각이 충분합니다.'
    : g <= 4 ? '상위권 — 틀린 문항의 해설만 정리해도 한 단계 더 오릅니다.'
      : g <= 6 ? '중위권 — 자료를 읽는 순서(무엇을 묻는가 → 근거 찾기)를 다시 잡아 보세요.'
        : '기초를 다시 세울 때입니다. 틀린 문항의 ‘되돌아갈 단원’부터 읽고 다시 응시해 보세요.';
}
function mkChList() {
  const out = [];
  MK_ITEMS.forEach(q => {
    const last = out[out.length - 1];
    if (last && last.ch === q.ch) last.n.push(q.no);
    else out.push({ ch: q.ch, label: q.chLabel, n: [q.no] });
  });
  return out;
}
function mkLast() { return store.get('mockLast', null); }
/* 칸을 고를 때는 스크롤 위치를 지킨다(전체 다시 그리기는 맨 위로 올라가므로) */
function mkRerender() {
  const y = window.scrollY;
  render();
  window.scrollTo({ top: y, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* 홈·실전 탭에서 쓰는 진입 카드 */
function mockHomeCard(mt) {
  const last = mkLast();
  const open = isOpen();
  return `<div class="card mk-banner" style="margin-top:${mt == null ? '0' : mt}">
    <div class="row"><b style="font-size:.98rem">수능형 모의고사</b><span class="sp"></span>
      <span class="tiny">${MK_ITEMS.length}문항 · ${MK_MIN}분</span></div>
    ${last ? `<p class="tiny" style="margin-top:.2rem">지난 응시 ${last.score}/${last.total} (${Math.round(last.score / last.total * 100)}점)</p>` : ''}
    <div class="row" style="margin-top:.55rem">
      <button class="btn" type="button" data-mk-start="${open ? 'full' : 'preview'}">${open ? '모의고사 시작' : `미리보기 ${MK_FREE}문항`}</button>
      <button class="btn sm ghost" type="button" data-go="${last ? '#/mock/result' : '#/mock'}">${last ? '지난 결과' : '안내'}</button>
    </div>
  </div>`;
}
function mockEntryCard() {
  return `<div class="card" style="margin-top:.7rem;border-color:var(--accent)">
    <div class="row">
      <div class="sp">
        <div class="h2" style="margin:0"><span class="n">모의고사</span>수능형 실전 ${MK_ITEMS.length}문항</div>
        <p class="tiny" style="margin-top:.2rem">자료 제시 + 보기 조합형 · ${MK_MIN}분 제한시간 · 자동 채점·등급 · 보기별 해설</p>
      </div>
      <button class="btn sm" type="button" data-go="#/mock">들어가기</button>
    </div>
  </div>`;
}

/* 화면: 모의고사 안내 */
function viewMock() {
  const last = mkLast();
  const open = isOpen();
  const live = store.get('mockLive', null);
  const rows = mkChList().map(g => `<tr><td>${esc(g.label)}</td><td>${g.n.join(', ')}번</td></tr>`).join('');
  return `
  <div class="card mk-banner">
    <div class="row"><b style="font-size:1rem">수능형 실전 모의고사</b><span class="sp"></span>
      <span class="tiny">${MK_ITEMS.length}문항 · ${MK_MIN}분</span></div>
    <p class="tiny" style="margin-top:.25rem">${open ? '자료·보기 조합형 · 자동 채점과 보기별 해설' : `1~${MK_FREE}번 미리보기 (${MK_PMIN}분). 인증하면 전체 응시가 열립니다.`}</p>
    <button class="btn block" style="margin-top:.6rem" type="button" data-mk-start="${open ? 'full' : 'preview'}">${open ? '모의고사 시작' : `미리보기 시작 (${MK_FREE}문항)`}</button>
    ${live ? `<button class="btn ghost block sm" style="margin-top:.4rem" type="button" data-go="#/mock/run">응시 중인 시험 이어서 풀기</button>` : ''}
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="h2">단원별 문항</div>
    <div class="tw"><table class="mtb" style="margin-top:.3rem"><tr><th>단원</th><th>문항</th></tr>${rows}</table></div>
  </div>

  ${last ? `<div class="card" style="margin-top:.7rem">
    <div class="row"><b>지난 응시</b><span class="sp"></span>
      <span class="tiny">${new Date(last.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
    <div class="stat" style="margin-top:.45rem">
      <div><b>${last.score}/${last.total}</b><span>맞힌 문항</span></div>
      <div><b>${Math.round(last.score / last.total * 100)}</b><span>100점 환산</span></div>
      <div><b>${mkGrade(Math.round(last.score / last.total * 100))}</b><span>등급</span></div>
    </div>
    <button class="btn sm ghost block" style="margin-top:.45rem" type="button" data-go="#/mock/result">결과와 해설 보기</button>
  </div>` : ''}`;
}

/* 화면: 응시 */
function viewMockRun() {
  const r = mkResume();
  if (!r) {
    return `<div class="card"><div class="h2"><span class="n">모의고사</span>응시 중인 시험이 없습니다</div>
      <p class="muted" style="font-size:.9rem">제한시간이 끝났거나 아직 시작하지 않았습니다. 모의고사 안내에서 다시 시작해 주세요.</p>
      <button class="btn block" style="margin-top:.6rem" type="button" data-go="#/mock">모의고사 안내로</button></div>`;
  }
  const no = r.ids[r.idx];
  const q = MK_BY_NO[no];
  if (!q) { mkStopTimer(); mkRun = null; mkSaveLive(); return `<div class="card">문항을 찾을 수 없습니다.</div>`; }
  const ans = r.answers[no] || 0;
  const doneN = r.ids.filter(n => r.answers[n]).length;

  const omr = r.ids.map(n => {
    const c = ['omr-b'];
    if (r.answers[n]) c.push('done');
    if (r.flags[n]) c.push('flag');
    if (n === no) c.push('cur');
    return `<button class="${c.join(' ')}" type="button" data-mk-jump="${n}" aria-label="${n}번${r.answers[n] ? ' 답함' : ''}${r.flags[n] ? ' 체크' : ''}">${n}</button>`;
  }).join('');

  const opts = q.choices.map((c, k) => {
    const n = k + 1;
    return `<button class="mopt${ans === n ? ' sel' : ''}" type="button" data-mk-pick="${n}">
      <span class="cn">${CIRC[k]}</span><span style="flex:1">${esc(c)}</span></button>`;
  }).join('');

  return `
  <div class="mk-timerbar">
    <div class="tl"><span class="k">남은 시간</span><b id="mkTimer" class="${mkLeft() <= 5 * 60000 ? 'warn' : ''}">${mkFmt(mkLeft())}</b></div>
    <div class="tr">
      ${r.pausedLeft != null ? `<button class="chip" type="button" data-mk-pause="resume">계속</button>`
        : `<button class="chip" type="button" data-mk-pause="pause">일시정지</button>`}
      <button class="chip go" type="button" data-mk-submit="1">제출</button>
    </div>
  </div>
  <div class="card" style="margin-top:.55rem">
    <div class="row"><span class="tiny">답한 문항 <b>${doneN}</b>/${r.ids.length}</span><span class="sp"></span>
      <span class="tiny">${r.mode === 'preview' ? `미리보기 ${MK_FREE}문항` : `${MK_ITEMS.length}문항·${MK_MIN}분`}</span></div>
    <div class="omr" style="margin-top:.4rem">${omr}</div>
  </div>
  <div class="card" style="margin-top:.7rem">
    <div class="row"><span class="badge">${q.no}번</span><span class="tiny">${esc(q.chLabel)}</span><span class="sp"></span>
      <button class="chip${r.flags[no] ? ' on' : ''}" type="button" data-mk-flag="${no}">${r.flags[no] ? '✓ 체크됨' : '나중에 보기'}</button></div>
    ${q.mat ? `<div class="matbox">${q.mat}</div>` : ''}
    <p class="qstem" style="margin-top:.5rem">${esc(q.stem)}</p>
    ${q.bogi ? `<div class="bogibox"><div class="bh">〈보기〉</div>${q.bogi.map((b, i) => `<div class="bl"><b>${['ㄱ', 'ㄴ', 'ㄷ'][i]}.</b><span>${esc(b)}</span></div>`).join('')}</div>` : ''}
    ${opts}
  </div>
  <div class="row" style="margin-top:.8rem">
    <button class="btn ghost${r.idx === 0 ? ' off' : ''}" type="button" data-mk-move="-1" ${r.idx === 0 ? 'disabled' : ''}>‹ 이전</button>
    ${no !== r.ids[r.ids.length - 1]
      ? `<button class="btn" type="button" data-mk-move="1">다음 문항 ›</button>`
      : `<button class="btn" type="button" data-mk-submit="1">제출하고 채점</button>`}
  </div>
`;
}

/* 채점·제출 */
function mkSubmit(auto) {
  if (!mkRun) return;
  const r = mkRun;
  const unanswered = r.ids.filter(n => !r.answers[n]).length;
  const finish = () => {
    let right = 0;
    r.ids.forEach(n => { if (r.answers[n] === MK_BY_NO[n].answer) right++; });
    const res = { at: Date.now(), mode: r.mode, answers: r.answers, score: right, total: r.ids.length,
      auto: !!auto, spent: Math.max(1, Math.round((Date.now() - r.startedAt) / 60000)) };
    store.set('mockLast', res);
    store.set('mockLive', null);
    mkRun = null; mkStopTimer();
    mkOnlyWrong = false;
    closeSheet();
    go('#/mock/result');
    toast(auto ? '제한시간이 끝나 자동 제출되었습니다' : '채점이 끝났습니다 — 해설을 확인하세요');
  };
  if (auto) { finish(); return; }
  sheet('제출하고 채점할까요?', `
    <p class="muted" style="font-size:.9rem">${unanswered ? `아직 답하지 않은 문항이 <b>${unanswered}개</b> 있습니다. 미응답은 오답으로 채점됩니다.` : '모든 문항에 답했습니다.'}</p>
    <p class="tiny" style="margin-top:.35rem">제출하면 바로 채점되고 보기별 해설이 열립니다.</p>
    <div class="row" style="margin-top:.8rem">
      <button class="btn ghost" type="button" data-close="1">계속 풀기</button>
      <button class="btn" type="button" id="mkDoSubmit">제출</button>
    </div>`, root => {
    const b = root.querySelector('#mkDoSubmit');
    if (b) b.addEventListener('click', finish);
  });
}

/* 화면: 결과·해설 */
function viewMockResult() {
  const res = mkLast();
  if (!res) {
    return `<div class="card"><div class="h2"><span class="n">모의고사</span>아직 응시 기록이 없습니다</div>
      <p class="muted" style="font-size:.9rem">모의고사를 풀고 제출하면 점수·등급과 보기별 해설이 여기에 남습니다.</p>
      <button class="btn block" style="margin-top:.6rem" type="button" data-go="#/mock">모의고사 보기</button></div>`;
  }
  const pct = Math.round(res.score / res.total * 100);
  const g = mkGrade(pct);
  const wrong = res.total - res.score;
  const shown = MK_ITEMS.filter(q => res.mode === 'preview' ? q.no <= res.total : true)
    .filter(q => !mkOnlyWrong || res.answers[q.no] !== q.answer);

  const strip = MK_ITEMS.filter(q => res.mode === 'preview' ? q.no <= res.total : true).map(q => {
    const a = res.answers[q.no];
    const ok = a === q.answer;
    return `<button class="mk-num ${ok ? 'ok' : (a ? 'no' : 'blank')}" type="button" data-mk-jump2="${q.no}" title="${q.no}번 ${ok ? '정답' : (a ? '오답' : '미응답')}">${q.no}</button>`;
  }).join('');

  const items = shown.map(q => {
    const a = res.answers[q.no];
    const ok = a === q.answer;
    const opts = q.choices.map((c, k) => {
      const n = k + 1;
      const cls = n === q.answer ? ' right' : (n === a ? ' wrong' : '');
      const mark = n === q.answer ? '정답' : (n === a ? '내 답' : '');
      return `<div class="mopt${cls}" style="cursor:default"><span class="cn">${CIRC[k]}</span>
        <span style="flex:1">${esc(c)}${mark ? ` <b class="tag">${mark}</b>` : ''}</span></div>`;
    }).join('');
    const whys = [1, 2, 3, 4, 5].map(k => {
      const label = q.bogi ? ['ㄱ', 'ㄴ', 'ㄱ, ㄴ', 'ㄴ, ㄷ', 'ㄱ, ㄴ, ㄷ'][k - 1] : CIRC[k - 1];
      return `<div class="wh${k === q.answer ? ' right' : ''}"><b>${CIRC[k - 1]} ${label}</b><span>${esc(q.why[String(k)] || '')}</span></div>`;
    }).join('');
    return `<details class="mk-q" id="mkq-${q.no}"${ok ? '' : ' open'}>
      <summary><span class="mk-no-badge">${q.no}</span><span class="badge ${ok ? 'ok' : 'lock'}">${ok ? '정답' : (a ? '오답' : '미응답')}</span>
        <span class="t">${esc(q.chLabel)} · 정답 ${CIRC[q.answer - 1]}</span></summary>
      <div class="body">
        ${q.mat ? `<div class="matbox">${q.mat}</div>` : ''}
        <p class="qstem" style="margin-top:.4rem">${esc(q.stem)}</p>
        ${q.bogi ? `<div class="bogibox"><div class="bh">〈보기〉</div>${q.bogi.map((b, i) => `<div class="bl"><b>${['ㄱ', 'ㄴ', 'ㄷ'][i]}.</b><span>${esc(b)}</span></div>`).join('')}</div>` : ''}
        ${opts}
        <div class="sol" style="margin-top:.6rem"><h3>정답 근거</h3><div class="txt">${esc(q.why[String(q.answer)])}</div></div>
        <div class="whylist">${whys}</div>
        <div class="ptbox"><b>핵심 출제 포인트</b><br>${esc(q.point)}</div>
      </div></details>`;
  }).join('');

  return `
  <div class="card mk-banner">
    <div class="row"><span class="badge gold">${res.mode === 'preview' ? `미리보기 ${res.total}문항` : `${MK_ITEMS.length}문항`}</span>
      <span class="sp"></span><span class="tiny">${new Date(res.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
    <div class="row" style="margin-top:.5rem;align-items:flex-end">
      <div class="sp"><b class="mk-score">${res.score}<small>/${res.total}</small></b>
        <p class="tiny" style="margin-top:.1rem">100점 환산 ${pct}점 · ${res.spent}분 사용${res.auto ? ' · 자동 제출' : ''}</p></div>
      <div style="text-align:center"><b class="mk-grade">${g}<small>등급</small></b></div>
    </div>
    <div class="meter" style="margin-top:.6rem"><i style="width:${pct}%"></i></div>
    <p class="tiny" style="margin-top:.45rem">${mkGradeWord(g)}</p>
    <div class="mk-numstrip">${strip}</div>
    ${res.mode === 'preview' ? `<div class="ptbox" style="margin-top:.6rem"><b>미리보기 4문항 채점입니다.</b> ${AUTH.channel === 'play' ? '전체 잠금 해제를 구매하면' : '정품 인증을 하면'} ${MK_ITEMS.length}문항 전체 응시와 등급 산출이 열립니다.
      <div style="margin-top:.4rem"><button class="btn sm gold" type="button" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button></div></div>` : ''}
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="row">
      <div class="sp"><div class="h2" style="margin:0"><span class="n">문항</span>${mkOnlyWrong ? `오답 ${wrong}문항` : `전체 ${res.total}문항`}</div>
        <p class="tiny" style="margin-top:.2rem">문항을 누르면 자료·보기·선지별 해설이 펼쳐집니다.</p></div>
      <button class="chip${mkOnlyWrong ? ' on' : ''}" type="button" data-mk-only="${mkOnlyWrong ? '0' : '1'}">${mkOnlyWrong ? '전체 보기' : '오답만 보기'}</button>
    </div>
    ${items || `<div class="empty">틀린 문항이 없습니다. 아주 좋습니다!</div>`}
    <div class="row" style="margin-top:.8rem">
      <button class="btn sm" type="button" data-mk-start="${isOpen() ? 'full' : 'preview'}">다시 응시</button>
      <button class="btn sm ghost" type="button" data-go="#/mock">모의고사 안내</button>
      <button class="btn sm ghost" type="button" data-go="#/review">오답·복습</button>
    </div>
  </div>`;
}

/* 모의고사 조작 */
function mockClick(e) {
  const st = e.target.closest('[data-mk-start]');
  if (st) { mkBegin(st.getAttribute('data-mk-start')); return true; }
  const nw = e.target.closest('[data-mk-new]');
  if (nw) { mkFresh(nw.getAttribute('data-mk-new')); return true; }
  if (e.target.closest('[data-mk-resume]')) {
    const r = mkResume();
    closeSheet();
    if (r) { go('#/mock/run'); } else { toast('이어서 풀 응시가 없습니다'); render(); }
    return true;
  }
  const pk = e.target.closest('[data-mk-pick]');
  if (pk && mkRun) {
    const no = mkRun.ids[mkRun.idx];
    mkRun.answers[no] = Number(pk.getAttribute('data-mk-pick'));
    delete mkRun.flags[no];
    mkSaveLive();
    mkRerender();
    return true;
  }
  const jp = e.target.closest('[data-mk-jump]');
  if (jp && mkRun) {
    const no = Number(jp.getAttribute('data-mk-jump'));
    const i = mkRun.ids.indexOf(no);
    if (i >= 0) { mkRun.idx = i; mkSaveLive(); render(); }
    return true;
  }
  const j2 = e.target.closest('[data-mk-jump2]');
  if (j2) {
    const no = Number(j2.getAttribute('data-mk-jump2'));
    mkOnlyWrong = false;
    render();
    const el = document.getElementById('mkq-' + no);
    if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); }
    return true;
  }
  const mv = e.target.closest('[data-mk-move]');
  if (mv && mkRun) {
    const d = Number(mv.getAttribute('data-mk-move'));
    mkRun.idx = Math.max(0, Math.min(mkRun.ids.length - 1, mkRun.idx + d));
    mkSaveLive(); render();
    return true;
  }
  const fl = e.target.closest('[data-mk-flag]');
  if (fl && mkRun) {
    const no = Number(fl.getAttribute('data-mk-flag'));
    if (mkRun.flags[no]) delete mkRun.flags[no]; else mkRun.flags[no] = true;
    mkSaveLive(); mkRerender();
    return true;
  }
  const pa = e.target.closest('[data-mk-pause]');
  if (pa && mkRun) {
    if (pa.getAttribute('data-mk-pause') === 'pause') {
      mkRun.pausedLeft = Math.max(0, mkRun.deadline - Date.now());
      mkStopTimer();
    } else {
      mkRun.deadline = Date.now() + (mkRun.pausedLeft || 0);
      mkRun.pausedLeft = null;
    }
    mkSaveLive(); render(); mkStartTimer();
    return true;
  }
  if (e.target.closest('[data-mk-submit]')) { if (mkRun) mkSubmit(false); else toast('응시 중인 시험이 없습니다'); return true; }
  const on = e.target.closest('[data-mk-only]');
  if (on) { mkOnlyWrong = on.getAttribute('data-mk-only') === '1'; render(); return true; }
  return false;
}

/* ── 그리기 ─────────────────────────────────────────────── */
function render() {
  route = parseHash();
  let html = '';
  let title = TITLES.learn;
  if (route.name === 'home') { html = viewHome(); title = '역사 브릿지'; }
  else if (route.name === 'unit') { html = viewUnit(route.id); title = U[route.id] ? U[route.id].label + ' ' + U[route.id].title : '단원'; }
  else if (route.name === 'sec') {
    const f = findSec(route.id);
    html = viewSec(route.id);
    title = f ? f.u.label + ' ' + f.u.title : '본문';
  }
  else if (route.name === 'quiz') { html = viewQuizList(); title = '실전'; }
  else if (route.name === 'timeline') { html = viewTimeline(route.ch); title = '연표 ' + (D.stats.timeline || ''); }
  else if (route.name === 'run') { html = viewRun(route); title = '문제 풀이'; }
  else if (route.name === 'review') { html = viewReview(); title = '오답·복습'; }
  else if (route.name === 'road') { html = viewRoad(); title = '로드맵'; }
  else if (route.name === 'auth') { html = viewAuth(); title = '책 소개'; }
  else if (route.name === 'mock') { html = viewMock(); title = '모의고사'; }
  else if (route.name === 'mockrun') { html = viewMockRun(); title = '모의고사 응시'; }
  else if (route.name === 'mockres') { html = viewMockResult(); title = '모의고사 결과'; }

  app.innerHTML = html;
  $('#abTitle').textContent = title;
  $('#btnBack').hidden = ['home', 'quiz', 'review', 'road', 'auth', 'mock', 'timeline'].includes(route.name);
  const tab = tabOf(route);
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (route.name === 'auth') afterAuth();
  if (route.name === 'mockrun') mkStartTimer(); else mkStopTimer();
}

/* ── 이벤트 ─────────────────────────────────────────────── */
$('#btnBack')
  .addEventListener('click', () => {
    if (history.length > 1) history.back();
    else go('#/', true);
  });

document.querySelectorAll('.tab').forEach(b => {
  b.addEventListener('click', () => {
    const t = b.dataset.tab;
    go({ learn: '#/', quiz: '#/quiz', auth: '#/auth' }[t]);
  });
});

/* 위임 — 화면마다 다시 붙이지 않아도 되는 클릭 */
app.addEventListener('click', e => {
  if (mockClick(e)) return;
  const g = e.target.closest('[data-go]');
  if (g) { go(g.getAttribute('data-go')); return; }
  const pick = e.target.closest('[data-pick]');
  if (pick && run) {
    const qid = pick.getAttribute('data-qid');
    const q = Q[qid];
    const no = Number(pick.getAttribute('data-pick'));
    if (data.q[qid] && data.q[qid].a != null) return;
    record(qid, no, no === q.answer);
    render();
    return;
  }
  const nx = e.target.closest('[data-next]');
  if (nx && run) {
    run.idx += 1;
    render();
    return;
  }
  const wk = e.target.closest('[data-week]');
  if (wk) {
    const k = wk.getAttribute('data-week');
    if (data.weeks[k]) delete data.weeks[k]; else data.weeks[k] = Date.now();
    save({ weeks: data.weeks });
    render();
    return;
  }
  const tc = e.target.closest('[data-tlch]');
  if (tc) { const v = tc.getAttribute('data-tlch'); go(v ? '#/timeline/' + v : '#/timeline'); return; }
  const tk = e.target.closest('[data-tlkind]');
  if (tk) { tlKind = tk.getAttribute('data-tlkind'); render(); return; }
  const st = e.target.closest('[data-step]');
  if (st) { roadStep = st.getAttribute('data-step'); render(); return; }
  const rd = e.target.closest('#btnRead');
  if (rd) {
    const sid = rd.getAttribute('data-sid');
    if (data.read[sid]) delete data.read[sid]; else data.read[sid] = Date.now();
    save({ read: data.read });
    toast(data.read[sid] ? '학습 완료로 표시했습니다' : '표시를 해제했습니다');
    render();
    return;
  }
  if (e.target.closest('#btnQuick')) { startQuick(); return; }
  if (e.target.closest('#btnDue')) { startDue(); return; }
  if (e.target.closest('#btnReset')) { resetLocal(); return; }
});

function startQuick() {
  const now = Date.now();
  const due = dueIds(now).filter(id => !lockedQ(Q[id]));
  const unsolved = ALLQ.filter(q => !data.q[q.id] && !lockedQ(q)).map(q => q.id);
  const pool = due.length ? due.slice(0, 3) : (unsolved.length ? unsolved : ALLQ.filter(q => !lockedQ(q)).map(q => q.id));
  const pick = [];
  const src = pool.slice();
  while (pick.length < 3 && src.length) {
    pick.push(src.splice(Math.floor(Math.random() * src.length), 1)[0]);
  }
  if (!pick.length) return toast('먼저 단원을 읽어 보세요');
  run = { ids: pick, idx: 0, unit: Q[pick[0]].unit, single: pick.length === 1 };
  go('#/run/q/' + pick[0]);
}

function startDue() {
  const due = dueIds().filter(id => U[Q[id].unit].free || isOpen());
  if (!due.length) return toast('오늘 복습할 문항이 없습니다');
  run = { ids: due, idx: 0, unit: Q[due[0]].unit };
  go('#/run/q/' + due[0]);
}

function resetLocal() {
  const signed = !!AUTH.user;
  sheet('이 기기의 학습 기록을 지울까요?', `
    <p class="muted" style="font-size:.9rem">이 기기에 저장된 읽은 절·푼 문항·오답·주차 체크가 지워집니다.</p>
    ${signed ? `<p class="tiny" style="margin-top:.35rem">Google 계정(${esc(AUTH.user.email || '')})에 저장된 기록은 그대로 남습니다. 그것도 지우려면 아래 두 번째 버튼을 누르세요.</p>` : ''}
    <div class="row" style="margin-top:.8rem">
      <button class="btn ghost" data-close="1" type="button">취소</button>
      <button class="btn" type="button" id="doReset">이 기기만 지우기</button>
    </div>
    ${signed ? `<button class="btn ghost block sm" style="margin-top:.5rem;color:var(--no);border-color:var(--no)" type="button" id="doResetAll">계정에 저장된 기록까지 지우기</button>` : ''}
    `, root => {
    root.querySelector('#doReset').addEventListener('click', () => {
      data.read = {}; data.q = {}; data.weeks = {};
      store.set('data', data);
      closeSheet(); toast('이 기기 기록을 지웠습니다'); render();
    });
    const all = root.querySelector('#doResetAll');
    if (all) all.addEventListener('click', async () => {
      all.disabled = true; all.textContent = '지우는 중…';
      const r = await clearCloud();
      if (!r.ok) { all.disabled = false; all.textContent = '계정에 저장된 기록까지 지우기'; toast(errText(r.code)); return; }
      data.read = {}; data.q = {}; data.weeks = {};
      store.set('data', data);
      closeSheet(); toast('이 기기와 계정의 기록을 지웠습니다'); render();
    });
  });
}

/* 인증 화면의 동작 */
function afterAuth() {
  const s = AUTH;
  const on = (id, ev, fn) => { const el = $('#' + id); if (el) el.addEventListener(ev, fn); };
  on('btnIapBuy', 'click', async () => { const r = await buyFullUnlock(); if (r && r.ok) { toast('전체 잠금 해제 완료'); render(); } });
  on('btnIapRestore', 'click', async () => { const r = await restorePurchases(true); if (r && r.ok) { toast('구매가 복원되었습니다'); render(); } });
  on('btnIapLogin', 'click', async e => { const b = e.currentTarget; b.disabled = true; b.textContent = '로그인 창을 여는 중…'; const r = await login(); if (!r.ok) { b.disabled = false; b.textContent = 'Google 로그인하고 구매 기록 남기기 (선택)'; } });
  on('btnLogin', 'click', async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = '로그인 창을 여는 중…';
    const r = await login();
    if (!r.ok) { b.disabled = false; b.textContent = 'Google 계정으로 로그인'; }
  });
  on('btnLogin2', 'click', async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = '로그인 창을 여는 중…';
    const r = await login();
    if (!r.ok) { b.disabled = false; b.textContent = 'Google 계정으로 로그인'; }
  });
  on('btnLogout', 'click', () => { logout(); });
  on('btnRefresh', 'click', async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = '확인 중…';
    await refresh();
  });
  on('btnCode', 'click', async e => {
    const msg = $('#codeMsg');
    const v = ($('#codeInput') || {}).value || '';
    if (!v.trim()) { msg.style.color = 'var(--no)'; msg.textContent = '코드를 입력해 주세요.'; return; }
    const b = e.currentTarget; b.disabled = true; b.textContent = '확인 중…';
    const r = await redeemCode(v);
    b.disabled = false; b.textContent = '코드 사용';
    msg.style.color = r.ok ? 'var(--ok)' : 'var(--no)';
    msg.textContent = r.ok ? '인증되었습니다. 132문항 전체와 부록 A가 열렸습니다.' :
      r.code === 'used' ? '이미 사용된 코드입니다.' :
      r.code === 'not-found' ? '없는 코드입니다. 다시 확인해 주세요.' :
      r.code === 'wrong-book' ? '이 책의 코드가 아닙니다.' : errText(r.code);
    if (r.ok) { toast('정품 인증 완료'); render(); }
  });
  on('btnReq', 'click', async e => {
    const msg = $('#reqMsg');
    const orderNo = ($('#orderNo') || {}).value || '';
    if (orderNo.trim().length < 2) { msg.style.color = 'var(--no)'; msg.textContent = '주문번호를 2자 이상 적어 주세요.'; return; }
    const b = e.currentTarget; b.disabled = true; b.textContent = '보내는 중…';
    const r = await submitRequest({ vendor: $('#vendor').value, orderNo: orderNo.trim(), memo: ($('#memo') || {}).value || '' });
    b.disabled = false; b.textContent = '인증 신청하기';
    msg.style.color = r.ok ? 'var(--ok)' : 'var(--no)';
    msg.textContent = r.ok ? '신청을 보냈습니다. 확인 후 이 계정에 인증이 들어갑니다.' : errText(r.code);
    if (r.ok) loadMyReqs();
  });
  on('btnAdminLoad', 'click', async e => {
    e.currentTarget.disabled = true; e.currentTarget.textContent = '불러오는 중…';
    await loadAdmin();
  });
  on('btnIssue', 'click', async e => {
    e.currentTarget.disabled = true; e.currentTarget.textContent = '발급 중…';
    const r = await adminIssue(5);
    e.currentTarget.disabled = false; e.currentTarget.textContent = '코드 5개 발급';
    if (r.ok) { toast('코드 ' + r.codes.length + '개를 발급했습니다'); await loadAdmin(); }
    else toast(errText(r.code));
  });
  if (s.user && !isOpen()) loadMyReqs();
  if (s.admin && adminData) renderAdmin();
}

async function loadMyReqs() {
  const box = $('#myReqList');
  if (!box) return;
  const r = await loadMyRequests();
  myReqs = r.items || [];
  if (!myReqs.length) { box.innerHTML = myReqs === null ? '' : ''; return; }
  const label = { pending: '확인 중', approved: '승인됨', rejected: '반려' };
  box.innerHTML = `<p class="tiny" style="font-weight:800;color:var(--accent);margin-bottom:.2rem">내 신청</p>` +
    myReqs.map(x => `<div class="list-row"><span class="t">${esc(x.vendor || '')} · ${esc(x.orderNo || '')}</span>
      <span class="badge ${x.status === 'approved' ? 'ok' : (x.status === 'rejected' ? 'lock' : 'gold')}">${label[x.status] || x.status}</span></div>`).join('');
}

async function loadAdmin() {
  const r = await adminLoad();
  if (!r.ok) { toast(errText(r.code)); return; }
  adminData = r;
  renderAdmin();
}

function renderAdmin() {
  const box = $('#adminList');
  if (!box || !adminData) return;
  box.innerHTML = adminData.requests.length ? adminData.requests.map(x => `
    <div class="list-row">
      <span class="t">${esc(x.email || '')}<br><span class="tiny">${esc(x.vendor || '')} · ${esc(x.orderNo || '')} · ${esc(x.memo || '')}</span></span>
      ${x.status === 'pending'
        ? `<button class="chip" data-approve="${x.id}" type="button">승인</button><button class="chip" data-reject="${x.id}" type="button">반려</button>`
        : `<span class="badge ${x.status === 'approved' ? 'ok' : 'lock'}">${x.status === 'approved' ? '승인' : '반려'}</span>`}
    </div>`).join('') + `<p class="tiny" style="margin-top:.4rem">1회용 코드 ${adminData.codes.filter(c => !c.used).length}개 미사용 / 모두 ${adminData.codes.length}개</p>`
    : `<p class="tiny">역사 브릿지 신청이 없습니다.</p>`;
  box.querySelectorAll('[data-approve]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    const r = await adminDecide(b.getAttribute('data-approve'), 'approved');
    if (r.ok) { toast('승인했습니다'); await loadAdmin(); } else { b.disabled = false; toast(errText(r.code)); }
  }));
  box.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    const r = await adminDecide(b.getAttribute('data-reject'), 'rejected');
    if (r.ok) { await loadAdmin(); } else { b.disabled = false; toast(errText(r.code)); }
  }));
}

/* ── 쓰다듬기(스와이프) ─────────────────────────────────── */
let tStart = null;
app.addEventListener('touchstart', e => {
  if (route.name !== 'sec' || e.touches.length !== 1) { tStart = null; return; }
  tStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
}, { passive: true });
app.addEventListener('touchend', e => {
  if (!tStart || route.name !== 'sec') return;
  const t = e.changedTouches[0];
  const dx = t.clientX - tStart.x, dy = t.clientY - tStart.y;
  const dt = Date.now() - tStart.t;
  tStart = null;
  if (dt > 800 || Math.abs(dx) < 70 || Math.abs(dy) > 60) return;
  const f = findSec(route.id);
  if (!f) return;
  const { u, i } = f;
  const next = dx < 0 ? u.sections[i + 1] : u.sections[i - 1];
  if (next) go('#/sec/' + next.id);
}, { passive: true });

/* ── 인증 상태가 바뀌면 화면 갱신 ───────────────────────── */
let authSig = '';
onAuth(() => {
  const sig = [AUTH.ready, AUTH.auth, AUTH.admin, AUTH.error, AUTH.channel, AUTH.iapOwned, AUTH.iapPrice, AUTH.buyBusy, AUTH.buyError, AUTH.billingAvailable, (AUTH.user && AUTH.user.email) || ''].join('|');
  const changed = sig !== authSig;
  authSig = sig;
  if (!changed) return;                    // 동기화 시각·busy 변화로는 화면을 그리지 않는다(입력 보존)
  render();
});

/* ── 시작 ───────────────────────────────────────────────── */
applyTheme();
if (!location.hash) history.replaceState(null, '', '#/');
render();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
