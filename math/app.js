/* ── 『중학 수학 브릿지』(중1·중2 기초에서 중3 핵심, 고1 공통수학까지) 독자 전용 학습 웹앱 ──
   정본 v3.6(258쪽) 그대로: ① 기초 다지기 → ② 핵심 개념 38절 → ③ 특강 A·B·C → ④ 실전 132문항.
   책에서 덜어낸 추가 예제 175건(단계별 풀이·정답)을 앱에서 모두 연습한다.
   2026-12-13부터 로그인·정품 인증 없이 8장 전체가 열린다.
   ───────────────────────────────────────────────────────────────────────── */
import {
  state as AUTH, onChange as onAuth, isOpen, login, logout, refresh, clearCloud,
  submitRequest, loadMyRequests, redeemCode, adminLoad, adminDecide, adminIssue,
  buyFullUnlock, restorePurchases
} from './sera-auth.js?v=20270101iap1';

const D = window.MATH_DATA;
const BOOK = D.book;
const ALLUNITS = D.units;
const UNITS = ALLUNITS.filter(u => u.kind !== 'prob');
const U = {};
ALLUNITS.forEach(u => { U[u.id] = u; });
const QUIZ = D.quiz;
const Q = {};
QUIZ.forEach(q => { Q[q.no] = q; });
const EX = D.extras;
const EXU = {};
EX.forEach(e => { EXU[e.uid] = e; });
const TOTALQ = QUIZ.length;
const TOTALEX = EX.length;
const DAY = 86400000;
const FREE_CH = 1;

const $ = (s, r) => (r || document).querySelector(s);
const app = $('#app');

/* ── 저장소 ─────────────────────────────────────────────── */
const KEY = 'math.v1.';
const store = {
  get(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
};
let data = store.get('data', null) || { v: 1, fontScale: 1, theme: 'light', read: {}, ex: {}, q: {}, weeks: {} };
data.read = data.read || {}; data.q = data.q || {}; data.ex = data.ex || {}; data.weeks = data.weeks || {};
let applyingRemote = false;

function save(patch) {
  store.set('data', data);
  /* 서버에는 이 앱의 기록(math 한 칸)을 통째로 올린다 — 중첩 map 이 부분 갱신으로 지워지지 않게 */
  if (!applyingRemote && window.__mathPush) window.__mathPush({ all: true });
}
/* sera-auth.js 가 부르는 다리 */
let cloudPushFn = null;
window.SeraMath = {
  get data() { return data; },
  cloudPush(fn) { cloudPushFn = fn; window.__mathPush = fn; },
  pushAll() { if (cloudPushFn) cloudPushFn({ all: true }); },
  adopt(remote) {
    applyingRemote = true;
    try {
      ['read', 'q', 'ex', 'weeks'].forEach(k => {
        const r = remote[k] || {}, mine = data[k] || {};
        Object.keys(r).forEach(id => {
          const a = mine[id], b = r[id];
          if (k === 'read') { if (!a || (b && b > a)) mine[id] = b; }
          else if (k === 'weeks') { if (b) mine[id] = b; }
          else if (k === 'ex') { if (!a || ((b.t || 0) > (a.t || 0))) mine[id] = b; }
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
  t._h = setTimeout(() => t.classList.remove('show'), 2400);
}
function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return (d.getMonth() + 1) + '/' + d.getDate();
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

/* 수식 — KaTeX 가 준비되면 그린다(없으면 원문 \( \) 그대로) */
function typeset(root) {
  const el = root || app;
  if (!window.renderMathInElement) return false;
  try {
    window.renderMathInElement(el, {
      delimiters: [{ left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true }],
      throwOnError: false,
      ignoredTags: ['script', 'noscript', 'style', 'textarea', 'option', 'pre', 'code']
    });
    return true;
  } catch (e) { return false; }
}
function typesetLater() {
  if (typeset()) return;
  let n = 0;
  const t = setInterval(() => { n += 1; if (typeset() || n > 20) clearInterval(t); }, 150);
}

/* ── 테마·글씨 크기 ──────────────────────────────────────── */
function applyTheme() {
  const root = document.documentElement;
  const mode = data.theme === 'dark' ? 'dark' : 'light';
  root.setAttribute('data-mode', mode);
  root.setAttribute('data-scale', String(data.fontScale || 1));
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#10161f' : '#16304f');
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
  applyTheme(); save({ theme: data.theme }); render();
});

/* ── 진도·복습 계산 ──────────────────────────────────────── */
const isFreeQ = q => q.ch === FREE_CH;
const lockedQ = q => !isFreeQ(q) && !isOpen();
const isFreeEx = e => e.ch === FREE_CH;
const lockedEx = e => !isFreeEx(e) && !isOpen();
const readCount = () => UNITS.reduce((a, u) => a + u.sections.filter(s => data.read[s.id]).length, 0);
const secCount = () => UNITS.reduce((a, u) => a + u.sections.length, 0);
const exDone = () => EX.filter(e => data.ex[e.uid]).length;
function qSolved(ids) { return (ids || QUIZ.map(q => q.no)).filter(no => data.q[no] && data.q[no].ok != null).length; }
function qOk() { return QUIZ.filter(q => data.q[q.no] && data.q[q.no].ok === 1).length; }
function dueNos(now) {
  const t = now || Date.now();
  return QUIZ.filter(q => {
    const s = data.q[q.no];
    if (!s || s.ok == null) return false;
    return (s.r3 && t >= s.r3) || (s.r7 && t >= s.r7);
  }).map(q => q.no);
}
function noteNos(now) {
  const t = now || Date.now();
  return QUIZ.filter(q => {
    const s = data.q[q.no];
    if (!s || s.ok == null) return false;
    return s.ok === 0 || (s.r3 && t < s.r3) || (s.r7 && t < s.r7);
  }).map(q => q.no);
}
function upcoming(day, now) {
  const t = now || Date.now();
  return QUIZ.filter(q => {
    const s = data.q[q.no];
    if (!s) return false;
    const at = day === 3 ? s.r3 : s.r7;
    return at && at > t;
  }).length;
}
function wrongCount() { return QUIZ.filter(q => data.q[q.no] && data.q[q.no].ok === 0).length; }
function unitRead(u) {
  const total = u.sections.length;
  const done = u.sections.filter(s => data.read[s.id]).length;
  return { done, total, all: total > 0 && done === total };
}
function recordQuiz(no, ok, given) {
  const now = Date.now();
  const s = data.q[no] || {};
  s.a = given != null ? given : s.a;
  s.n = (s.n || 0) + 1;
  s.t = now;
  s.seen = true;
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
  data.q[no] = s;
  save({ q: { [no]: s } });
  return s;
}
function markSeen(no, given) {
  const s = data.q[no] || {};
  s.seen = true;
  if (given != null) s.a = given;
  s.t = Date.now();
  data.q[no] = s;
  save({ q: { [no]: s } });
}

/* ── 라우팅 ─────────────────────────────────────────────── */
const TITLES = { home: '수학 브릿지', unit: '단원', sec: '본문', quiz: '예제·실전', ex: '추가 예제', exd: '예제', run: '실전 문제', review: '오답·복습', road: '로드맵', auth: '책 소개' };
let route = { name: 'home' };

function parseHash() {
  const h = (location.hash || '').replace(/^#\/?/, '');
  const p = h.split('/').filter(Boolean).map(decodeURIComponent);
  if (!p.length) return { name: 'home' };
  if (p[0] === 'unit') return { name: 'unit', id: p[1] };
  if (p[0] === 'sec') return { name: 'sec', id: p[1] };
  if (p[0] === 'quiz') return { name: 'quiz' };
  if (p[0] === 'ex') return { name: 'ex', unit: p[1] || '' };
  if (p[0] === 'exd') return { name: 'exd', uid: p[1] };
  if (p[0] === 'run') return { name: 'run', unit: p[1], q: p[2] ? Number(p[2]) : 0 };
  if (p[0] === 'review') return { name: 'review' };
  if (p[0] === 'road') return { name: 'road' };
  if (p[0] === 'auth') return { name: 'auth' };
  return { name: 'home' };
}
function go(hash, replace) {
  if (replace) { history.replaceState(null, '', hash); render(); }
  else location.hash = hash;
}
function tabOf(r) {
  if (r.name === 'auth') return 'auth';
  if (['quiz', 'ex', 'exd', 'run', 'review'].includes(r.name)) return 'quiz';
  return 'learn';
}
window.addEventListener('hashchange', () => render());

/* ── 공통 조각 ──────────────────────────────────────────── */
function lockBadge(u) { return ''; }
function chapterUnits() { return UNITS.filter(u => u.kind === 'chapter'); }
function specialUnits() { return UNITS.filter(u => u.kind === 'special'); }
function appendixUnits() { return UNITS.filter(u => u.kind === 'appendix'); }

const KIND_LABEL = { basic: '① 기초 다지기', core: '② 핵심 개념', summary: '장 정리', special: '특강', appendix: '부록' };

function sectionsHTML(u) {
  const groups = [];
  ['basic', 'core', 'summary', 'special', 'appendix'].forEach(k => {
    const items = u.sections.filter(s => s.kind === k);
    if (items.length) groups.push({ k, items });
  });
  return groups.map(g => `
    <p class="grouplab">${esc(KIND_LABEL[g.k] || g.k)}</p>
    ${g.items.map(s => {
      const done = !!data.read[s.id];
      return `<button class="secitem${done ? ' read' : ''}" type="button" data-go="#/sec/${s.id}">
        <span class="bdg">${esc(s.badge || '·')}</span>
        <span class="t">${esc(s.title)}</span>
        <span class="ck" aria-hidden="true">${done ? '✓' : ''}</span>
      </button>`;
    }).join('')}`).join('');
}

function unitRow(u) {
  const r = unitRead(u);
  const locked = u.kind === 'chapter' ? (!u.free && !isOpen()) : !isOpen();
  const bits = [];
  if (u.sections.length) bits.push(`${r.done}/${r.total}절`);
  if (u.quizN) bits.push(`실전 ${u.quizN}문항`);
  if (u.exN) bits.push(`예제 ${u.exN}`);
  const sub = locked ? '인증 후 열립니다' : (bits.join(' · ') || '');
  return `<button class="unit${u.kind === 'chapter' && u.free ? ' free' : ''}" type="button" data-go="#/unit/${u.id}">
    <span class="no">${esc(u.label).replace('특강 ', '특강<br>').replace('부록 ', '부록<br>')}</span>
    <span class="bd"><span class="t">${esc(u.kind === 'chapter' ? u.title : (u.lead || u.title))}</span>
      <span class="s">${esc(sub)}</span></span>
    <span class="arw" aria-hidden="true">${locked ? '🔒' : '›'}</span>
  </button>`;
}

/* ── 화면: 홈(학습) ─────────────────────────────────────── */
function viewHome() {
  const solved = qSolved();
  const due = dueNos().length;
  const last = store.get('last', null);
  const lastSec = last && findSec(last.sec) ? last : null;
  return `
  <div class="card homebar">
    <span class="hstat">읽은 절 <b>${readCount()}</b>/${secCount()}</span>
    <span class="hstat">푼 예제 <b>${exDone()}</b>/${TOTALEX}</span>
    ${due ? `<span class="hstat due">복습 ${due}</span>` : ''}
    <span class="sp"></span>
    ${lastSec ? `<button class="btn sm ghost" type="button" data-go="#/sec/${lastSec.sec}">이어서 읽기 ›</button>` : ''}
  </div>
  <div class="h2">단원</div>
  ${chapterUnits().map(unitRow).join('')}
  <div class="h2" style="margin-top:1rem">특강 — 고1로 건너가는 세 개의 다리</div>
  ${specialUnits().map(unitRow).join('')}
  <div class="h2" style="margin-top:1rem">부록</div>
  ${appendixUnits().map(unitRow).join('')}
  <button class="linkrow" type="button" data-go="#/road"><span>8주·12주 완주 계획</span><span class="d">${isOpen() ? '' : '›'}</span></button>
  <p class="foot">네트워크와 서버 사정으로 일시적으로 사용이 제한될 수 있습니다 · <a href="mailto:kyj5705@gmail.com">문의</a></p>`;
}

/* ── 화면: 단원 ─────────────────────────────────────────── */
function viewUnit(id) {
  const u = U[id];
  if (!u) return `<div class="empty">단원을 찾을 수 없습니다.</div>`;
  const locked = u.kind === 'chapter' ? (!u.free && !isOpen()) : !isOpen();
  const r = unitRead(u);
  const head = `
  <div class="card">
    <div class="row"><span class="badge">${esc(u.label)}</span><span class="sp"></span>
      <span class="tiny">${locked ? '🔒 인증 후' : (u.sections.length ? `읽은 절 ${r.done}/${r.total}` : '')}</span></div>
    <h2 style="font-size:1.18rem;margin:.4rem 0 0;letter-spacing:-.02em">${esc(u.kind === 'chapter' ? u.title : (u.lead || u.title))}</h2>
    ${u.kind === 'chapter' && u.lead ? `<p class="muted" style="margin-top:.3rem">${esc(u.lead)}</p>` : ''}
    ${u.goals && u.goals.length ? `<details style="margin-top:.5rem">
      <summary style="font-size:.82rem;font-weight:700;color:var(--accent);cursor:pointer">이 장의 목표 ${u.goals.length}</summary>
      <ol style="margin:.4rem 0 0 1.1rem;font-size:.86rem;line-height:1.7">${u.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ol>
    </details>` : ''}
  </div>`;

  if (locked) {
    return head + `
    <div class="card" style="margin-top:.7rem">
      <p class="muted" style="font-size:.9rem">책을 구입한 독자에게 열립니다. Ⅰ장은 무료입니다.</p>
      <button class="btn block" style="margin-top:.6rem" type="button" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증'}</button>
      <button class="btn ghost block sm" style="margin-top:.4rem" type="button" data-go="#/unit/ch1">Ⅰ장 무료로 보기</button>
    </div>`;
  }

  return head + `
  ${u.sections.length ? `<div class="card" style="margin-top:.7rem">${sectionsHTML(u)}</div>` : ''}
  ${u.quizN ? `<div class="card" style="margin-top:.7rem">
    <div class="row">
      <div class="sp"><b style="font-size:.92rem">실전 ${u.quizN}문항</b>
        <p class="tiny" style="margin-top:.15rem">푼 문항 ${qSolved(QUIZ.filter(q => q.unit === u.id).map(q => q.no))}/${u.quizN}</p></div>
      <button class="btn sm" type="button" data-go="#/run/${u.id}">시작</button>
    </div></div>` : ''}
  ${u.exN ? `<div class="card" style="margin-top:.7rem">
    <div class="row">
      <div class="sp"><b style="font-size:.92rem">추가 예제 ${u.exN}건</b>
        <p class="tiny" style="margin-top:.15rem">책에서 덜어낸 예제 — 단계별 풀이와 정답</p></div>
      <button class="btn sm ghost" type="button" data-go="#/ex/${u.id}">열기</button>
    </div></div>` : ''}`;
}

/* ── 화면: 절 본문 ──────────────────────────────────────── */
function findSec(sid) {
  for (const u of ALLUNITS) {
    const i = u.sections.findIndex(s => s.id === sid);
    if (i >= 0) return { u, s: u.sections[i], i };
  }
  return null;
}
function viewSec(sid) {
  const f = findSec(sid);
  if (!f) return `<div class="empty">찾을 수 없는 절입니다.</div>`;
  const { u, s, i } = f;
  const locked = u.kind === 'chapter' ? (!u.free && !isOpen()) : !isOpen();
  if (locked) {
    return `<div class="card"><div class="h2"><span class="n">🔒</span>${esc(u.label)}은 인증 후 열립니다</div>
      <p class="muted" style="font-size:.9rem">책을 구입하신 독자에게 열리는 절입니다. Ⅰ장은 무료로 보실 수 있습니다.</p>
      <div class="row" style="margin-top:.7rem"><button class="btn" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button>
      <button class="btn ghost" data-go="#/unit/ch1">Ⅰ장 무료 체험</button></div></div>`;
  }
  const prev = u.sections[i - 1], next = u.sections[i + 1];
  const done = !!data.read[s.id];
  store.set('last', { unit: u.id, sec: s.id, at: Date.now() });
  return `
  <div class="sec-head">
    <span class="bg">${s.badge && s.badge !== u.label ? esc(u.label) + ' · ' + esc(s.badge) : esc(u.label)}</span>
    <h2>${esc(s.title)}</h2>
    ${s.code ? `<div class="cd">${esc(s.code)}</div>` : ''}
  </div>
  <article class="book">${s.html}</article>
  <div class="card" style="margin-top:1rem">
    <button class="btn ${done ? 'ghost' : ''} block" type="button" id="btnRead" data-sid="${s.id}">
      ${done ? '✓ 학습 완료 표시됨 — 다시 누르면 해제' : '이 절 학습 완료로 표시'}</button>
  </div>
  <div class="sec-nav">
    ${prev ? `<button class="btn ghost" type="button" data-go="#/sec/${prev.id}">‹ 이전</button>` : `<button class="btn ghost" type="button" data-go="#/unit/${u.id}">‹ 단원</button>`}
    ${next ? `<button class="btn" type="button" data-go="#/sec/${next.id}">다음 ›</button>` : (u.quizN ? `<button class="btn" type="button" data-go="#/run/${u.id}">실전 ${u.quizN}문항 ›</button>` : `<button class="btn" type="button" data-go="#/unit/${u.id}">단원 ›</button>`)}
  </div>`;
}

/* ── 화면: 예제·실전(탭 첫 화면) ────────────────────────── */
function viewQuizHome() {
  const solved = qSolved();
  const ok = qOk();
  const due = dueNos().length;
  const exLocked = EX.filter(lockedEx).length;
  return `${AUTH.channel === 'play' ? payCard() : ''}
  <div class="card" style="margin-top:.7rem">
    <div class="row"><b style="font-size:1rem">책에서 덜어낸 추가 예제</b><span class="sp"></span>
      <span class="badge gold">${TOTALEX}건</span></div>
    <p class="tiny" style="margin-top:.25rem">단계별 풀이 · 정답 · 서술형 모범 답안 — 책에서 못 다룬 예제를 여기서 채웁니다.</p>
    <div class="meter" style="margin-top:.55rem"><i style="width:${Math.round(exDone() / TOTALEX * 100)}%"></i></div>
    <div class="row" style="margin-top:.35rem"><span class="tiny">익힌 예제 ${exDone()}/${TOTALEX}${exLocked ? ` · ${exLocked}건은 인증 후` : ''}</span></div>
    <button class="btn block" style="margin-top:.6rem" type="button" data-go="#/ex">추가 예제 열기</button>
  </div>

  <div class="card" style="margin-top:.7rem">
    <div class="row"><b style="font-size:1rem">실전 문제편</b><span class="sp"></span>
      <span class="badge">${TOTALQ}문항</span></div>
    <p class="tiny" style="margin-top:.25rem">책의 문제편 그대로 — 답을 써 보고 정답·풀이·보기별 해설로 확인합니다. 틀린 문항은 3일·7일 뒤 다시.</p>
    <div class="stat" style="margin-top:.6rem">
      <div><b>${solved}</b><span>푼 문항 / ${TOTALQ}</span></div>
      <div><b>${ok}</b><span>맞힌 문항</span></div>
      <div><b>${wrongCount()}</b><span>오답</span></div>
    </div>
    <div class="row" style="margin-top:.6rem">
      <button class="btn" type="button" data-go="#/run/ch1">Ⅰ장부터 풀기</button>
      <button class="btn ghost sm" type="button" data-go="#/review">오답·복습${due ? ` ${due}` : ''}</button>
    </div>
  </div>

  <div class="h2" style="margin-top:1rem">장별 실전 문항</div>
  <div class="card">
    ${QUIZ.length ? chapterUnits().map(u => {
      const qs = QUIZ.filter(q => q.unit === u.id);
      if (!qs.length) return '';
      const locked = u.free ? false : !isOpen();
      return `<button class="secitem" type="button" data-go="${locked ? '#/unit/' + u.id : '#/run/' + u.id}">
        <span class="bdg">${esc(u.label.replace('장', ''))}</span>
        <span class="t">${esc(u.title)}</span>
        <span class="tiny">${locked ? '🔒' : `${qSolved(qs.map(q => q.no))}/${qs.length}`}</span>
      </button>`;
    }).join('') : ''}
    ${QUIZ.filter(q => q.unit === 'prob').length ? `<button class="secitem" type="button" data-go="${isOpen() ? '#/run/prob' : '#/unit/spc'}">
        <span class="bdg">자료</span><span class="t">자료 해석 20문항</span>
        <span class="tiny">${isOpen() ? `${qSolved(QUIZ.filter(q => q.unit === 'prob').map(q => q.no))}/20` : '🔒'}</span></button>` : ''}
  </div>`;
}

/* ── 화면: 추가 예제 목록 ───────────────────────────────── */
function viewExList(unitId) {
  const cur = unitId || store.get('exFilter', '');
  const list = cur ? EX.filter(e => e.unit === cur) : EX;
  const chips = [''].concat(UNITS.filter(u => u.exN).map(u => u.id));
  const label = id => {
    if (!id) return '전체';
    const u = U[id];
    return u ? u.label.replace('장', '') : id;
  };
  const rows = [];
  let lastUnit = '';
  list.forEach(e => {
    const u = U[e.unit];
    if (!cur && e.unit !== lastUnit) {
      rows.push(`<p class="grouplab">${esc(u.label)} ${esc(u.title)}</p>`);
      lastUnit = e.unit;
    }
    const locked = lockedEx(e);
    const done = !!data.ex[e.uid];
    rows.push(`<button class="exrow${done ? ' done' : ''}" type="button" data-go="${locked ? '#/auth' : '#/exd/' + e.uid}">
      <span class="no">${e.no}</span>
      <span class="bd"><span class="q">${esc(e.plain)}${e.plain.length >= 120 ? '…' : ''}</span>
        <span class="m">${esc(e.sec)} ${esc(e.secTitle)}${done ? ' · ✓ 익힘' : ''}${locked ? ' · 🔒 인증 후' : ''}</span></span>
    </button>`);
  });
  const done = list.filter(e => data.ex[e.uid]).length;
  return `
  <div class="card">
    <div class="row"><b style="font-size:.98rem">추가 예제 ${list.length}건</b><span class="sp"></span>
      <span class="tiny">익힘 ${done}/${list.length}</span></div>
    <div class="row" style="margin-top:.5rem;gap:.3rem">
      ${chips.map(id => `<button class="chip" type="button" data-exfilter="${id}" aria-pressed="${id === cur}">${esc(label(id))}</button>`).join('')}
    </div>
  </div>
  <div class="card" style="margin-top:.7rem">${rows.join('')}</div>
  <p class="foot">8장 추가 예제 전체가 열려 있습니다 · 학습 표시는 이 기기에 저장됩니다.</p>`;
}

/* ── 화면: 추가 예제 하나 ───────────────────────────────── */
function viewExDetail(uid) {
  const e = EXU[uid];
  if (!e) return `<div class="empty">예제를 찾을 수 없습니다.</div>`;
  if (lockedEx(e)) {
    return `<div class="card"><div class="h2"><span class="n">🔒</span>인증 후 열립니다</div>
      <p class="muted" style="font-size:.9rem">${esc(U[e.unit].label)}의 추가 예제는 책을 구입하고 인증한 독자에게 열립니다. Ⅰ장 예제 23건은 무료입니다.</p>
      <div class="row" style="margin-top:.7rem"><button class="btn" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button>
      <button class="btn ghost" data-go="#/ex/ch1">Ⅰ장 예제 보기</button></div></div>`;
  }
  const siblings = EX.filter(x => x.unit === e.unit);
  const idx = siblings.findIndex(x => x.uid === e.uid);
  const prev = siblings[idx - 1], next = siblings[idx + 1];
  const done = !!data.ex[e.uid];
  return `
  <div class="sec-head">
    <span class="bg">${esc(U[e.unit].label)} · ${esc(e.sec)} ${esc(e.secTitle)}</span>
    <h2>추가 예제 ${e.no}</h2>
    <div class="cd">${esc(BOOK.title)} · 책에서 덜어낸 예제</div>
  </div>
  <div class="card">
    <p class="exq">${e.qHtml}</p>
    <details style="margin-top:.7rem">
      <summary style="font-weight:800;color:var(--accent);cursor:pointer;font-size:.92rem">단계별 풀이 ${e.steps.length}단계 보기</summary>
      <ul class="steplist">${e.steps.map(s => `<li>${s}</li>`).join('')}</ul>
    </details>
    <div id="ansWrap" style="margin-top:.7rem">
      <button class="btn gold block" type="button" id="btnAns" data-uid="${e.uid}">정답 보기</button>
    </div>
    <div class="row" style="margin-top:.7rem">
      <button class="btn ${done ? 'ghost' : ''} sm" type="button" id="btnExDone" data-uid="${e.uid}">${done ? '✓ 익힘 표시됨' : '익힘 완료로 표시'}</button>
      <span class="sp"></span>
      <button class="chip" type="button" data-go="#/ex/${e.unit}">목록</button>
    </div>
  </div>
  <div class="sec-nav">
    ${prev ? `<button class="btn ghost" type="button" data-go="#/exd/${prev.uid}">‹ 이전</button>` : `<button class="btn ghost" type="button" data-go="#/ex/${e.unit}">‹ 목록</button>`}
    ${next ? `<button class="btn" type="button" data-go="#/exd/${next.uid}">다음 ›</button>` : `<button class="btn" type="button" data-go="#/ex/${e.unit}">목록 ›</button>`}
  </div>`;
}

/* ── 화면: 실전 문제 풀이 ───────────────────────────────── */
let run = null;   // {ids:[no], idx, unit, from}
function viewRun(r) {
  if (!run || (r.unit && run.unit !== r.unit) || (r.q && !run.ids.includes(r.q))) {
    const u = U[r.unit];
    if (!u) return `<div class="empty">문항을 찾을 수 없습니다.</div>`;
    if (u.kind === 'chapter' && !u.free && !isOpen()) return lockedCard(u.id);
    if (u.id === 'prob' && !isOpen()) return lockedCard('prob');
    const ids = QUIZ.filter(q => q.unit === u.id).map(q => q.no);
    if (!ids.length) return `<div class="empty">문항이 없습니다.</div>`;
    const resume = ids.findIndex(no => !data.q[no] || data.q[no].ok == null);
    run = { ids, idx: resume >= 0 ? resume : 0, unit: u.id };
    if (r.q) { const k = ids.indexOf(r.q); if (k >= 0) run.idx = k; }
  }
  if (r.q && run.ids.includes(r.q)) {
    const k = run.ids.indexOf(r.q);
    if (k !== run.idx) run.idx = k;
  }
  const no = run.ids[run.idx];
  if (no == null) return resultCard();
  return questionCard(Q[no], run.idx, run.ids.length);
}
function lockedCard(unitId) {
  const u = U[unitId] || {};
  return `<div class="card"><div class="h2"><span class="n">🔒</span>인증 후 풀 수 있습니다</div>
    <p class="muted" style="font-size:.9rem">${esc(u.label || '')} ${esc(u.title || '')}의 문항은 책을 구입하고 인증한 독자에게 열립니다. Ⅰ장 13문항은 무료입니다.</p>
    <div class="row" style="margin-top:.7rem"><button class="btn" data-go="#/auth">${AUTH.channel === 'play' ? '전체 잠금 해제' : '정품 인증 안내'}</button>
    <button class="btn ghost" data-go="#/run/ch1">Ⅰ장 무료 체험</button></div></div>`;
}

function questionCard(q, i, n) {
  const s = data.q[q.no];
  const seen = !!(s && s.seen);
  const graded = !!(s && s.ok != null);
  const u = U[q.unit];
  return `
  <div class="qbar">
    <span class="n">${esc(u ? u.label : '')} ${i + 1}/${n}</span>
    <div class="meter" style="flex:1"><i style="width:${Math.round(i / n * 100)}%"></i></div>
    <button class="chip" type="button" data-go="#/quiz">목록</button>
  </div>
  <div class="card">
    <div class="qmeta">
      <span class="badge">${q.no}번</span>
      ${q.sec ? `<span class="tiny">${esc(q.sec)}절</span>` : ''}
      ${q.secId ? `<button class="chip" type="button" data-go="#/sec/${q.secId}">개념 보기</button>` : ''}
    </div>
    <p class="qstem">${q.html}</p>
    ${q.opts ? `<div class="optbox"><div class="oh">〈보기〉</div>${q.opts.map(o => `<div class="ol"><b>${o.k}</b><span>${o.text}</span></div>`).join('')}</div>` : ''}
    ${!seen ? `<input class="qinput" id="qAns" inputmode="text" autocomplete="off" spellcheck="false" placeholder="답을 적어 보세요 (적지 않고 바로 확인해도 됩니다)" aria-label="내 답" />
      <button class="btn block" style="margin-top:.55rem" type="button" data-reveal="${q.no}">정답·풀이 보기</button>
      <p class="tiny" style="text-align:center;margin-top:.5rem">종이에 풀고 답만 확인해도 됩니다.</p>`
      : seenBlock(q, s)}
  </div>
  ${seen ? `<div class="row" style="margin-top:.8rem">
    ${i + 1 < n ? `<button class="btn block" type="button" data-next="1">다음 문항 ›</button>`
      : `<button class="btn block" type="button" data-next="1">결과 보기 ›</button>`}
  </div>` : ''}`;
}

function seenBlock(q, s) {
  const graded = s && s.ok != null;
  const ok = s && s.ok === 1;
  return `
    ${s && s.a ? `<p class="tiny" style="margin-top:.3rem">내 답 — <b>${esc(s.a)}</b></p>` : ''}
    <div class="ansbox">
      <div class="lab">정답</div>
      <div class="v">${q.ansHtml}</div>
    </div>
    <div class="sol">
      <h3>풀이</h3>
      <div class="txt">${q.solHtml}</div>
      ${q.whyHtml && Object.keys(q.whyHtml).length ? `<div class="whylist">${Object.keys(q.whyHtml).map(k => `<div class="w"><b>${esc(k)}</b><span>${q.whyHtml[k]}</span></div>`).join('')}</div>` : ''}
    </div>
    ${graded
      ? `<div class="verdict ${ok ? 'ok' : 'no'}">${ok ? '✓ 맞았습니다' : `✕ 아쉽습니다 — 정답은 ${esc(q.ans)}`}</div>
         <p class="tiny">${ok ? (s.r7 ? `7일 뒤(${fmtDate(s.r7)})에 한 번 더 만납니다.` : (s.r3 ? `3일 뒤(${fmtDate(s.r3)})에 다시 확인합니다.` : '')) : `오답 노트에 담고 3일 뒤(${fmtDate(s.r3)}) 다시 냅니다.`}</p>`
      : `<div class="verdict ask">내 답과 정답을 비교해 보세요.</div>
         <div class="row"><button class="btn" type="button" data-grade="1" data-no="${q.no}">맞았어요</button>
         <button class="btn ghost" type="button" data-grade="0" data-no="${q.no}">틀렸어요</button></div>`}
    ${q.secId ? `<p class="tiny" style="margin-top:.5rem">되돌아갈 곳 — <a href="#/sec/${q.secId}">${esc(q.sec)}절 개념</a></p>` : ''}`;
}

function resultCard() {
  const ids = run.ids;
  const ok = ids.filter(no => data.q[no] && data.q[no].ok === 1).length;
  const u = U[run.unit] || {};
  const pct = Math.round(ok / ids.length * 100);
  return `
  <div class="card" style="text-align:center">
    <div class="h2" style="justify-content:center"><span class="n">결과</span>${esc(u.label || '')} ${esc(u.title || '')}</div>
    <p style="font-size:2rem;font-weight:800;color:var(--accent);line-height:1.2;margin:.4rem 0">${ok} / ${ids.length}</p>
    <p class="muted">${pct >= 80 ? '아주 좋습니다. 다음 장으로 넘어가세요.' : pct >= 60 ? '절반은 넘었습니다. 틀린 문항의 풀이를 한 번 더 읽어 보세요.' : '틀린 문항의 ‘되돌아갈 곳’을 따라 개념으로 돌아가 보세요.'}</p>
    <div class="meter" style="margin:.8rem 0"><i style="width:${pct}%"></i></div>
    <div class="row" style="justify-content:center">
      <button class="btn sm" type="button" data-retry="1">다시 풀기</button>
      <button class="btn sm ghost" type="button" data-go="#/review">오답 복습</button>
      <button class="btn sm ghost" type="button" data-go="#/quiz">예제·실전</button>
    </div>
  </div>`;
}

/* ── 화면: 오답·복습 ────────────────────────────────────── */
function viewReview() {
  const now = Date.now();
  const due = dueNos(now);
  const notes = noteNos(now);
  const rows = notes.map(no => {
    const q = Q[no], s = data.q[no];
    const when = s.r7 && now < s.r7 ? `7일 복습 ${fmtDate(s.r7)}` : (s.r3 && now < s.r3 ? `3일 복습 ${fmtDate(s.r3)}` : '오늘 복습');
    return `<button class="list-row" type="button" data-go="#/run/${q.unit}/${no}">
      <span class="t">${esc(U[q.unit] ? U[q.unit].label : '')} ${q.no}번 — ${esc(q.q.slice(0, 34))}${q.q.length > 34 ? '…' : ''}</span>
      <span class="d">${when}</span></button>`;
  }).join('');
  return `
  <div class="card">
    <div class="stat">
      <div><b>${qSolved()}</b><span>푼 문항 / ${TOTALQ}</span></div>
      <div><b>${Math.round(qOk() / TOTALQ * 100)}%</b><span>맞힌 비율</span></div>
      <div><b>${wrongCount()}</b><span>오답</span></div>
    </div>
    <div class="meter" style="margin-top:.6rem"><i style="width:${Math.round(qSolved() / TOTALQ * 100)}%"></i></div>
  </div>
  <div class="card" style="margin-top:.7rem">
    <div class="row"><b>오늘 복습 ${due.length}개</b><span class="sp"></span>
      <span class="tiny">3일 뒤 ${upcoming(3, now)} · 7일 뒤 ${upcoming(7, now)}</span></div>
    ${due.length ? `<button class="btn block" style="margin-top:.55rem" type="button" id="btnDue">오늘 복습 시작 (${due.length})</button>`
      : `<p class="tiny" style="margin-top:.35rem">오늘 복습할 문항이 없습니다.</p>`}
  </div>
  <div class="card" style="margin-top:.7rem">
    <div class="h2">오답 노트</div>
    ${rows || `<div class="empty">아직 오답이 없습니다.</div>`}
  </div>
  <div class="card" style="margin-top:.7rem">
    <div class="row"><span class="tiny">기록은 이 기기에만 저장됩니다.</span><span class="sp"></span>
      <button class="btn sm ghost" type="button" id="btnReset">기록 지우기</button></div>
  </div>`;
}

/* ── 화면: 로드맵 ───────────────────────────────────────── */
let roadStep = 'w8';
function viewRoad() {
  const all = D.roadmap[roadStep] || [];
  const coreMax = roadStep === 'w8' ? 8 : 12;
  const base = roadStep === 'w8' ? '8주' : '12주';
  const doneN = all.filter(r => data.weeks[roadStep + '-' + r.week]).length;
  const row = r => {
    const key = roadStep + '-' + r.week;
    const done = !!data.weeks[key];
    return `<div class="week">
      <div class="w">${r.week}주<small>${base}</small></div>
      <div class="bd">${r.unit ? `<button type="button" data-go="#/unit/${r.unit}" style="text-align:left"><span class="tk">${esc(r.task)}</span></button>` : `<span class="tk">${esc(r.task)}</span>`}
        <span class="pg">책 p.${esc(r.pages)}</span></div>
      <div class="ck"><button type="button" data-week="${key}" aria-pressed="${done}" aria-label="${r.week}주 완료">✓</button></div>
    </div>`;
  };
  return `
  <div class="card">
    <div class="row"><b>${base} 완주 계획</b><span class="sp"></span><span class="tiny">완주 ${doneN}/${coreMax}주</span></div>
    <div class="row" style="margin-top:.5rem">
      <button class="chip" type="button" data-step="w8" aria-pressed="${roadStep === 'w8'}">8주</button>
      <button class="chip" type="button" data-step="w12" aria-pressed="${roadStep === 'w12'}">12주</button>
    </div>
    <div class="meter" style="margin-top:.5rem"><i style="width:${Math.round(doneN / coreMax * 100)}%"></i></div>
  </div>
  <div class="card" style="margin-top:.7rem">${all.map(row).join('')}</div>
  <p class="foot">문제편은 8주를 마친 뒤 3일에 나누어 풉니다 — 하루 44문항.</p>`;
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
let myReqs = null, adminData = null;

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
  return `
  <div class="card">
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

/* ── 그리기 ─────────────────────────────────────────────── */
function render() {
  route = parseHash();
  let html = '';
  let title = '수학 브릿지';
  if (route.name === 'home') { html = viewHome(); title = '수학 브릿지'; }
  else if (route.name === 'unit') { html = viewUnit(route.id); title = U[route.id] ? U[route.id].label : '단원'; }
  else if (route.name === 'sec') {
    const f = findSec(route.id);
    html = viewSec(route.id);
    title = f ? (f.s.badge && f.s.badge !== f.u.label ? f.u.label + ' · ' + f.s.badge : f.u.label) : '본문';
  }
  else if (route.name === 'quiz') { html = viewQuizHome(); title = '예제·실전'; }
  else if (route.name === 'ex') { html = viewExList(route.unit); title = '추가 예제'; }
  else if (route.name === 'exd') { html = viewExDetail(route.uid); title = '추가 예제'; }
  else if (route.name === 'run') { html = viewRun(route); title = '실전 문제'; }
  else if (route.name === 'review') { html = viewReview(); title = '오답·복습'; }
  else if (route.name === 'road') { html = viewRoad(); title = '로드맵'; }
  else if (route.name === 'auth') { html = viewAuth(); title = '책 소개'; }

  app.innerHTML = html;
  $('#abTitle').textContent = title;
  $('#btnBack').hidden = ['home', 'quiz', 'review', 'road', 'auth', 'ex'].includes(route.name) && !(route.name === 'ex' && route.unit);
  const tab = tabOf(route);
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (route.name === 'auth') afterAuth();
  typeset();
}

/* ── 이벤트 ─────────────────────────────────────────────── */
$('#btnBack').addEventListener('click', () => {
  if (history.length > 1) history.back();
  else go('#/', true);
});
document.querySelectorAll('.tab').forEach(b => {
  b.addEventListener('click', () => {
    const t = b.dataset.tab;
    go({ learn: '#/', quiz: '#/quiz', auth: '#/auth' }[t]);
  });
});

app.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { go(g.getAttribute('data-go')); return; }
  const fl = e.target.closest('[data-exfilter]');
  if (fl) { const v = fl.getAttribute('data-exfilter'); store.set('exFilter', v); render(); return; }
  const rv = e.target.closest('[data-reveal]');
  if (rv) {
    const no = Number(rv.getAttribute('data-reveal'));
    const inp = $('#qAns');
    const given = inp && inp.value.trim() ? inp.value.trim() : '';
    markSeen(no, given || null);
    render();
    return;
  }
  const gr = e.target.closest('[data-grade]');
  if (gr) {
    const no = Number(gr.getAttribute('data-no'));
    recordQuiz(no, gr.getAttribute('data-grade') === '1', null);
    toast(gr.getAttribute('data-grade') === '1' ? '맞힘으로 기록했습니다' : '오답 노트에 담았습니다');
    render();
    return;
  }
  const nx = e.target.closest('[data-next]');
  if (nx && run) {
    run.idx += 1;            // 마지막 문항 뒤에는 결과 카드(viewRun 이 resultCard)
    render();
    return;
  }
  const rt = e.target.closest('[data-retry]');
  if (rt && run) {
    run.ids.forEach(no => { if (data.q[no]) { data.q[no].ok = null; data.q[no].seen = false; } });
    store.set('data', data); save({ q: data.q });
    run.idx = 0;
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
  const ea = e.target.closest('#btnAns');
  if (ea) {
    const uid = ea.getAttribute('data-uid');
    const ex = EXU[uid];
    const w = $('#ansWrap');
    if (ex && w) {
      w.innerHTML = `<div class="ansbox"><div class="lab">정답</div><div class="v">${ex.answerHtml}</div></div>
        ${ex.model ? `<div class="model">${ex.model}</div>` : ''}`;
      typeset(w);
    }
    return;
  }
  const ed = e.target.closest('#btnExDone');
  if (ed) {
    const uid = ed.getAttribute('data-uid');
    if (data.ex[uid]) delete data.ex[uid]; else data.ex[uid] = { t: Date.now() };
    save({ ex: data.ex });
    toast(data.ex[uid] ? '익힘으로 표시했습니다' : '표시를 해제했습니다');
    render();
    return;
  }
  if (e.target.closest('#btnDue')) { startDue(); return; }
  if (e.target.closest('#btnReset')) { resetLocal(); return; }
});

function startDue() {
  const due = dueNos();
  if (!due.length) return toast('오늘 복습할 문항이 없습니다');
  run = { ids: due, idx: 0, unit: Q[due[0]].unit };
  go('#/run/' + Q[due[0]].unit + '/' + due[0]);
}

function resetLocal() {
  const signed = !!AUTH.user;
  sheet('이 기기의 학습 기록을 지울까요?', `
    <p class="muted" style="font-size:.9rem">이 기기에 저장된 읽은 절·익힌 예제·푼 문항·오답·주차 체크가 지워집니다.</p>
    ${signed ? `<p class="tiny" style="margin-top:.35rem">Google 계정(${esc(AUTH.user.email || '')})에 저장된 기록은 그대로 남습니다.</p>` : ''}
    <div class="row" style="margin-top:.8rem">
      <button class="btn ghost" data-close="1" type="button">취소</button>
      <button class="btn" type="button" id="doReset">이 기기만 지우기</button>
    </div>
    ${signed ? `<button class="btn ghost block sm" style="margin-top:.5rem;color:var(--no);border-color:var(--no)" type="button" id="doResetAll">계정에 저장된 기록까지 지우기</button>` : ''}
    `, root => {
    root.querySelector('#doReset').addEventListener('click', () => {
      data.read = {}; data.q = {}; data.ex = {}; data.weeks = {};
      store.set('data', data);
      closeSheet(); toast('이 기기 기록을 지웠습니다'); render();
    });
    const all = root.querySelector('#doResetAll');
    if (all) all.addEventListener('click', async () => {
      all.disabled = true; all.textContent = '지우는 중…';
      const r = await clearCloud();
      if (!r.ok) { all.disabled = false; all.textContent = '계정에 저장된 기록까지 지우기'; toast(errText(r.code)); return; }
      data.read = {}; data.q = {}; data.ex = {}; data.weeks = {};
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
    msg.textContent = r.ok ? '인증되었습니다. 전체 단원과 예제·문항이 열렸습니다.' :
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
    b.disabled = false; b.textContent = '인증 신청';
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
  if (!myReqs.length) { box.innerHTML = ''; return; }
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
    : `<p class="tiny">중학 수학 신청이 없습니다.</p>`;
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

/* ── 스와이프로 절 넘기기 ───────────────────────────────── */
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
  if (!changed) return;
  render();
});

/* ── 시작 ───────────────────────────────────────────────── */
applyTheme();
if (!location.hash) history.replaceState(null, '', '#/');
render();
typesetLater();
window.addEventListener('load', () => typesetLater());
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
