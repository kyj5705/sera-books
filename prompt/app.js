/* ── 『프롬프트는 한 번에 끝나지 않는다』(김용조) 독자 전용 학습 웹앱 ──────────────
   8파트 65가지 사례의 네 칸(활용 방법 · 실제 프롬프트 · 결과 · 응용)을 그대로 담고,
   책에 실린 프롬프트마다 복사 단추를 붙였습니다. PART 1은 무료, PART 2~8은 책 구입
   인증(Google 1인 1계정 · 주문번호 승인 또는 1회용 코드) 뒤에 열립니다.
   ───────────────────────────────────────────────────────────────────────── */
import {
  state as AUTH, onChange as onAuth, isOpen, login, logout, refresh, clearCloud,
  submitRequest, loadMyRequests, redeemCode, adminLoad, adminDecide, adminIssue
} from './sera-auth.js?v=20261213g';

const D = window.SERA_PROMPT_DATA;
const CASES = D.cases, PARTS = D.parts, PROMPTS = D.prompts, BOOK = D.book;
const BY = {}, PBY = {};
CASES.forEach(c => { BY[c.no] = c; });
PROMPTS.forEach(p => { PBY[p.id] = p; });
const PART = {};
PARTS.forEach(p => { PART[p.no] = p; });
const PARTCASES = {};
CASES.forEach(c => { (PARTCASES[c.part] = PARTCASES[c.part] || []).push(c); });

const $ = (s, r) => (r || document).querySelector(s);
const app = $('#app');
const DAY = 86400000;
const ADMIN = 'kyj5705@gmail.com';

/* ── 저장소 ─────────────────────────────────────────────── */
const KEY = 'prompt.v1.';
const store = {
  get(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
};
let data = store.get('data', null) || { v: 1, fontScale: 1, theme: 'light', done: {}, fav: {} };
data.done = data.done || {}; data.fav = data.fav || {};
let applyingRemote = false;

function save(patch) {
  store.set('data', data);
  if (!applyingRemote && window.__prPush) window.__prPush(patch);
}
let cloudPushFn = null;
window.SeraPrompt = {
  get data() { return data; },
  cloudPush(fn) { cloudPushFn = fn; window.__prPush = fn; },
  pushAll() { if (cloudPushFn) cloudPushFn({ all: true }); },
  adopt(remote) {
    applyingRemote = true;
    try {
      ['done', 'fav'].forEach(k => {
        const r = remote[k] || {}, mine = data[k] || {};
        Object.keys(r).forEach(id => {
          const a = mine[id], b = r[id];
          if (!a || (b && b > a)) mine[id] = b;
        });
        data[k] = mine;
      });
      if (remote.fontScale && !store.get('fontSet', false)) data.fontScale = remote.fontScale;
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
function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2000);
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
  if (meta) meta.setAttribute('content', mode === 'dark' ? '#101725' : '#1e3557');
}
$('#btnFont').addEventListener('click', () => {
  data.fontScale = (data.fontScale || 1) % 4 + 1;
  store.set('data', data); store.set('fontSet', true);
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

/* ── 잠금·진도 ───────────────────────────────────────────── */
const lockedCase = c => c.part > 1 && !isOpen();
const lockedPrompt = p => p.part > 1 && !isOpen();
const isDone = no => !!data.done[no];
/* 사례 65가지 = 최종 프롬프트가 있는 사례. 화면 안내 쪽(4-1·5-1·6-1)은 진도에서 뺀다. */
const LEARNABLE = new Set(PROMPTS.filter(p => p.kind === 'main').map(p => p.no));
const isLearn = no => LEARNABLE.has(no);
const doneCount = () => CASES.filter(c => isLearn(c.no) && data.done[c.no]).length;
function partDone(no) { return (PARTCASES[no] || []).filter(c => isLearn(c.no) && data.done[c.no]).length; }
function partLearn(no) { return (PARTCASES[no] || []).filter(c => isLearn(c.no)).length; }

/* ── 경로 ───────────────────────────────────────────────── */
function parseHash() {
  const h = (location.hash || '#/home').replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const seg = path.split('/').filter(Boolean);
  const q = {};
  (qs || '').split('&').filter(Boolean).forEach(kv => {
    const [k, v] = kv.split('=');
    q[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return { seg, q };
}
function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}
function tabOf(seg) {
  if (!seg.length || seg[0] === 'home' || seg[0] === 'part' || seg[0] === 'case' || seg[0] === 'search') return 'learn';
  if (seg[0] === 'prompts') return 'prompts';
  return 'auth';
}

/* ── 복사 ───────────────────────────────────────────────── */
async function writeClip(t) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(t);
      return true;
    }
  } catch (e) { /* 아래 fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    ta.setSelectionRange(0, t.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) { return false; }
}
const CP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M6.5 15H5.5A1.5 1.5 0 0 1 4 13.5v-8A1.5 1.5 0 0 1 5.5 4h8A1.5 1.5 0 0 1 15 5.5v1"/></svg>';
const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" width="14" height="14"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';

function promptTextFor(pid, root) {
  const p = PBY[pid];
  if (!p) return '';
  let t = p.text;
  if (root) {
    root.querySelectorAll('input[data-slotidx]').forEach(inp => {
      const i = Number(inp.dataset.slotidx);
      const v = (inp.value || '').trim();
      if (v && p.slots[i]) t = t.split(p.slots[i]).join(v);
    });
  }
  return t;
}
async function doCopy(btn) {
  const pid = btn.dataset.copy;
  const p = PBY[pid];
  if (!p) return;
  if (lockedPrompt(p)) { openLockSheet(p); return; }
  const card = btn.closest('.pcard') || btn.closest('[data-pid]');
  const text = promptTextFor(pid, card);
  const ok = await writeClip(text);
  if (!ok) { toast('복사하지 못했습니다. 문장을 길게 눌러 직접 복사해 주세요.'); return; }
  const label = btn.querySelector('span') || btn;
  const old = label.textContent;
  btn.classList.add('done');
  label.textContent = '복사됨 ✓';
  toast('프롬프트를 복사했습니다 — 그대로 붙여넣으세요');
  setTimeout(() => {
    btn.classList.remove('done');
    label.textContent = old;
  }, 1800);
}

/* ── 블록 그리기 ─────────────────────────────────────────── */
const CARDY = new Set(['draft', 'take', 'pf', 'still', 'two', 'cards', 'smap', 'tl', 'blank', 'step3', 'tri', 'sm']);

function tableHTML(b) {
  const rows = b.rows || [], head = b.head || [];
  if (!rows.length) return '';
  const ncol = Math.max(...rows.map(r => r.length));
  if (CARDY.has(b.cls)) {
    const boxes = [];
    rows.forEach(r => r.forEach(cell => {
      if (!cell) return;
      const parts = cell.split('\n');
      const head = parts.shift() || '';
      const rest = parts.filter(Boolean).map(esc).join('<br>');
      boxes.push('<div class="mbox">' + (parts.length ? '<b>' + esc(head) + '</b>' : '') +
        (parts.length ? '<br>' + rest : esc(head)) + '</div>');
    }));
    return '<div class="mgrid">' + boxes.join('') + '</div>';
  }
  let h = '<div class="tbl-wrap"><table class="tbl">';
  if (head.length) {
    h += '<thead><tr>' + head.map(x => '<th>' + nl2br(x) + '</th>').join('') + '</tr></thead>';
  }
  h += '<tbody>';
  rows.forEach(r => {
    h += '<tr>' + r.map((c, i) => {
      const cls = (!head.length && ncol === 2 && i === 0) ? ' class="plain1"' : '';
      return '<td' + cls + '>' + nl2br(c) + '</td>';
    }).join('') + '</tr>';
  });
  h += '</tbody></table></div>';
  return h;
}

function promptCard(pid, opts) {
  opts = opts || {};
  const p = PBY[pid];
  if (!p) return '';
  if (lockedPrompt(p)) return lockBox(p);
  const lines = p.text.split('\n');
  let body = '';
  lines.forEach((ln, i) => {
    const isHead = i === 0 && /다\.$|하라\.$|마라\.$/.test(ln.trim());
    body += '<p' + (isHead ? ' class="bl"' : '') + '>' + esc(ln) + '</p>';
  });
  let slots = '';
  if (p.slots.length && opts.slots !== false) {
    slots = '<div class="slots"><div class="sh">대괄호를 내 상황으로 채우면 그대로 복사됩니다 (비워 두면 원문 그대로)</div>' +
      p.slots.map((s, i) =>
        '<div class="sf"><label title="' + esc(s) + '">' + esc(s) + '</label>' +
        '<input data-slotidx="' + i + '" type="text" autocomplete="off" placeholder="' +
        esc(s.replace(/^\[|\]$/g, '')) + ' 넣기" aria-label="' + esc(s) + ' 채우기"></div>').join('') +
      '</div>';
  }
  return '<div class="pcard" data-pid="' + pid + '">' +
    '<div class="ph"><span class="lab">' + esc(p.label || '지금 쓰는 문장') + '</span>' +
    '<button class="copybtn" type="button" data-copy="' + pid + '">' + CP_ICON + '<span>복사</span></button></div>' +
    '<div class="pb">' + body + '</div>' + slots +
    '<div class="pfoot">' +
    '<button class="copybtn" type="button" data-copy="' + pid + '">' + CP_ICON + '<span>' +
    (p.slots.length ? '빈칸 채워 복사' : '이 문장 복사') + '</span></button>' +
    '<button class="chip" type="button" data-copyraw="' + pid + '">원문 그대로 복사</button>' +
    '<span class="sp"></span><span class="tiny">' + esc(p.no) + '</span></div></div>';
}

function lockBox(p) {
  return '<div class="pcard locked" data-pid="' + p.id + '">' +
    '<div class="ph"><span class="lab">' + LOCK_ICON + ' ' + esc(p.label || '프롬프트') + '</span>' +
    '<span class="badge lock">인증 후</span></div>' +
    '<div class="pb" style="filter:blur(3.5px);user-select:none">' +
    esc(p.text.slice(0, 120)) + '…</div>' +
    '<div class="pfoot"><button class="btn sm" type="button" data-go="#/auth">책 구입 인증하고 열기</button>' +
    '<span class="sp"></span><span class="tiny">' + esc(p.no) + '</span></div></div>';
}

function queryLine(qid) {
  const p = PBY[qid];
  if (!p) return '';
  if (lockedPrompt(p)) {
    return '<div class="qline"><span class="tx">' + LOCK_ICON + ' 다시 물은 한 줄 — 인증 후 복사할 수 있습니다</span>' +
      '<button class="chip cp" type="button" data-go="#/auth">인증</button></div>';
  }
  return '<div class="qline"><span class="tx">위 질문을 그대로 써도 됩니다 — <b>' +
    esc(p.label.replace(/^다시 물은 한 줄 — /, '')) + '</b></span>' +
    '<button class="copybtn small cp" type="button" data-copy="' + qid + '">' + CP_ICON + '<span>질문 복사</span></button></div>';
}

function baHTML(b) {
  return '<div class="ba">' +
    '<div class="off"><div class="k">' + esc(b.l.k || '막연하게 물으면') + '</div>' +
    '<div class="q">“' + esc(b.l.q || '') + '”</div><div class="a">' + (b.l.a || '') + '</div></div>' +
    '<div class="on"><div class="k">' + esc(b.r.k || '세 가지를 넣으면') + '</div>' +
    '<div class="q">“' + esc(b.r.q || '') + '”</div><div class="a">' + (b.r.a || '') + '</div></div>' +
    '</div>';
}

function renderBlocks(c) {
  let out = '';
  c.blocks.forEach(b => {
    switch (b.t) {
      case 'sec':
        out += '<div class="sec">' +
          (b.h ? '<div class="h">' + esc(b.h) + '</div>' : '') +
          '<div class="t">' + esc(b.title || '') + '</div>' +
          (b.sub ? '<div class="s">' + esc(b.sub) + '</div>' : '') + '</div>';
        break;
      case 'p': out += '<div class="body">' + b.h + '</div>'; break;
      case 'prompt': out += promptCard(b.pid); break;
      case 'query': out += queryLine(b.qid); break;
      case 'ba': out += baHTML(b); break;
      case 'note': out += '<div class="note">' + b.h + '</div>'; break;
      case 'rev': out += '<div class="rev"><div class="k">' + esc(b.k || '다시 물은 자리') + '</div><div class="t">' + b.h + '</div></div>'; break;
      case 'verdict': out += '<div class="verdict"><div class="k">' + esc(b.k || '판정') + '</div><div class="t">' + b.h + '</div></div>'; break;
      case 'safety': out += '<div class="safety"><b>안전선</b> &nbsp;' + b.h + '</div>'; break;
      case 'src': out += '<div class="src">' + b.h + '</div>'; break;
      case 'list':
        out += '<div class="listbox">' + (b.head ? '<div class="h">' + esc(b.head) + '</div>' : '') +
          (b.ordered ? '<ol>' + b.items.map(x => '<li>' + x + '</li>').join('') + '</ol>'
                     : b.items.map(x => '<p>' + x + '</p>').join('')) + '</div>';
        break;
      case 'steps':
        out += '<div class="steps">' + b.items.map((it, i) =>
          '<div class="it"><span class="n">' + (i + 1) + '</span><span><b>' + esc(it[0]) + '</b> ' + esc(it[1] || '') + '</span></div>').join('') + '</div>';
        break;
      case 'mock': out += '<div class="mock">' + b.h + '</div>'; break;
      case 'figs':
        out += '<div class="figs">' + b.items.map(it =>
          '<figure data-zoom="' + esc(it.src) + '"><img src="' + esc(it.src) + '" alt="' + esc(it.alt || '') +
          '" loading="lazy"><figcaption>' + (it.capHtml || nl2br(it.cap || '')) + '</figcaption></figure>').join('') + '</div>';
        break;
      case 'chat':
        out += '<div class="chat"><span class="plus" aria-hidden="true">＋</span>' +
          '<span class="tx">' + esc(b.text) + '</span><span class="send">보내기</span></div>';
        break;
      case 'table': out += tableHTML(b); break;
      default: break;
    }
  });
  return out;
}

/* ── 화면: 학습 홈 ───────────────────────────────────────── */
function progressBar(done, total) {
  const pct = total ? Math.round(done / total * 100) : 0;
  return '<div class="meter"><i style="width:' + pct + '%"></i></div>';
}
function lastCase() {
  const l = data.last;
  if (l && BY[l]) return BY[l];
  return CASES[0];
}
function viewHome() {
  const done = doneCount(), total = BOOK.caseCount;
  const lc = lastCase();
  const partCards = PARTS.map(p => {
    const free = p.no === 1, lock = p.no > 1 && !isOpen();
    const dn = partDone(p.no);
    return '<button class="partcard ' + (free ? 'free' : (lock ? 'lock' : '')) + '" type="button" data-go="#/part/' + p.no + '">' +
      '<span class="no">' + (free ? '무료' : 'P' + p.no) + '</span>' +
      '<span class="bd"><span class="t">PART ' + p.no + ' · ' + esc(p.name) + '</span>' +
      '<span class="s">' + esc(p.blurb) + '</span>' +
      '<span class="meta">' + (lock ? '<span class="badge lock">' + LOCK_ICON + ' 인증 후</span>' : '<span class="badge ' + (free ? 'gold' : 'ok') + '">' + (free ? '무료 공개' : '열림') + '</span>') +
      '<span class="badge">' + p.count + '사례</span><span class="badge">프롬프트 ' + p.prompts + '</span>' +
      '</span>' +
      '<span class="meta">' + progressBar(dn, partLearn(p.no)) + '<span class="tiny">' + dn + '/' + partLearn(p.no) + '</span></span>' +
      '</span><span class="arw">›</span></button>';
  }).join('');

  return '<section class="hero">' +
    '<div class="k">김용조 지음 · 8파트 ' + BOOK.caseCount + '가지</div>' +
    '<h2>프롬프트는<br>한 번에 끝나지 않는다</h2>' +
    '<p>' + esc(BOOK.subtitle) + '</p>' +
    '<div class="st"><span>PART 1 무료</span><span>프롬프트 ' + BOOK.promptCount + '개 복사</span><span>다시 물은 한 줄 ' + BOOK.queryCount + '개</span></div>' +
    '<div class="prog"><div class="pl"><span>학습 완료</span><span>' + done + ' / ' + total + '</span></div>' +
    progressBar(done, total) + '</div>' +
    '</section>' +
    '<div class="searchwrap"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
    '<input id="qHome" type="search" placeholder="사례·프롬프트 검색 (예: 견적서, 반값, 사과)" aria-label="검색"></div>' +
    '<div class="row" style="margin-top:.6rem">' +
    '<button class="btn sm" type="button" data-go="#/case/' + lc.no + '">' + (isDone(lc.no) ? '다시 보기' : '이어 학습') + ' · ' + lc.no + '</button>' +
    '<button class="btn sm ghost" type="button" data-go="#/prompts">프롬프트집 열기</button></div>' +
    '<div class="grouplab">파트 — PART 1은 로그인 없이 무료</div>' + partCards +
    '<p class="foot">책 『' + esc(BOOK.title) + '』의 사례를 그대로 담았습니다.<br>' +
    '학습 표시와 즐겨찾기는 이 기기와 본인 Google 계정에만 저장됩니다.<br>' +
    '인터넷/서버 장애 시 서비스가 제한될 수 있습니다.</p>';
}

/* ── 화면: 파트 ──────────────────────────────────────────── */
function viewPart(no) {
  const p = PART[no];
  if (!p) return viewHome();
  const cs = PARTCASES[no] || [];
  const lock = no > 1 && !isOpen();
  const rows = cs.map(c => {
    const done = isDone(c.no);
    const lk = lockedCase(c);
    return '<button class="caseitem' + (done ? ' done' : '') + '" type="button" data-go="#/case/' + c.no + '">' +
      '<span class="no">' + esc(c.no) + '</span>' +
      '<span class="bd"><span class="t">' + esc(c.title) + '</span>' +
      (c.goal ? '<span class="g">' + esc(c.goal) + '</span>' : '') + '</span>' +
      (lk ? '<span class="lk">' + LOCK_ICON + '</span>' : (done ? '<span class="ck">✓</span>' : '<span class="arw" style="color:var(--ink-3)">›</span>')) +
      '</button>';
  }).join('');

  return '<div class="casehead"><div class="kick">PART ' + p.no + ' · ' + esc(p.name) + '</div>' +
    '<h2>' + esc(p.sub) + '</h2>' +
    '<p class="muted" style="font-size:.86rem">' + esc(p.blurb) + '</p>' +
    '<div class="row" style="margin-top:.6rem">' + (lock ? '<span class="badge lock">' + LOCK_ICON + ' 인증 후 열립니다</span>' : '<span class="badge ok">학습 가능</span>') +
    '<span class="badge">' + p.count + '사례</span><span class="badge">프롬프트 ' + p.prompts + '</span>' +
    '<span class="sp"></span><span class="tiny">' + partDone(p.no) + '/' + partLearn(p.no) + ' 완료</span></div>' +
    '<div style="margin-top:.7rem">' + progressBar(partDone(p.no), partLearn(p.no)) + '</div>' +
    '</div>' +
    (lock ? '<div class="card" style="margin-top:.7rem"><div class="h2">이 파트는 인증 후 열립니다</div>' +
      '<p class="muted" style="font-size:.88rem">PART 1(15가지)은 무료입니다. PART 2~8의 학습 내용과 프롬프트 복사는 책을 구입한 독자의 Google 계정 인증으로 열립니다.</p>' +
      '<button class="btn block" style="margin-top:.6rem" type="button" data-go="#/auth">책 구입 인증하기</button></div>' : '') +
    '<div class="card" style="margin-top:.7rem">' + rows + '</div>' +
    '<p class="foot">인터넷/서버 장애 시 서비스가 제한될 수 있습니다.</p>';
}

/* ── 화면: 사례 ──────────────────────────────────────────── */
function viewCase(no) {
  const c = BY[no];
  if (!c) return viewHome();
  data.last = no; store.set('data', data);
  const p = PART[c.part];
  const isLock = lockedCase(c);
  const idx = CASES.indexOf(c);
  const prev = CASES[idx - 1] || c, next = CASES[idx + 1] || c;

  let head = '<div class="casehead">' +
    '<div class="kick">PART ' + c.part + ' · ' + esc(p.name) + ' &nbsp;' + esc(p.sub) + '</div>' +
    '<div class="num">' + esc(c.no) + (isLock ? ' &nbsp;' + LOCK_ICON : '') + '</div>' +
    '<h2>' + esc(c.title) + '</h2>' +
    (c.goal ? '<div class="goalbox"><div class="lb">얻으려 한 것</div><div class="tx">' + esc(c.goal) + '</div></div>' : '') +
    (c.chips && c.chips.length ? '<div class="chips2">' + c.chips.map(ch =>
      '<div class="c"><span class="k">' + esc(ch[0]) + '</span><span class="v">' + nl2br(ch[1]) + '</span></div>').join('') + '</div>' : '') +
    '</div>';

  if (isLock) {
    const secs = c.blocks.filter(b => b.t === 'sec').map(b => b.title).filter(Boolean).slice(0, 6);
    return head +
      '<div class="card" style="margin-top:.7rem">' +
      '<div class="h2">' + LOCK_ICON + ' 이 사례는 인증 후 열립니다</div>' +
      '<p class="muted" style="font-size:.88rem">PART 1(15가지)은 무료입니다. PART 2~8의 본문·프롬프트 복사는 책을 구입한 독자의 Google 계정 인증으로 열립니다.</p>' +
      (secs.length ? '<div class="listbox" style="margin-top:.7rem"><div class="h">이 사례에서 다루는 것</div><ol>' +
        secs.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></div>' : '') +
      '<button class="btn block" style="margin-top:.7rem" type="button" data-go="#/auth">책 구입 인증하고 열기</button>' +
      '<button class="btn block ghost" style="margin-top:.45rem" type="button" data-go="#/part/1">무료 PART 1 보기</button>' +
      '</div>' +
      '<div class="navrow"><button class="btn ghost" type="button" data-go="#/case/' + prev.no + '">‹ ' + prev.no + '</button>' +
      '<button class="btn ghost" type="button" data-go="#/case/' + next.no + '">' + next.no + ' ›</button></div>' +
      '<p class="foot">인터넷/서버 장애 시 서비스가 제한될 수 있습니다.</p>';
  }

  const done = isDone(c.no);
  return head +
    '<div class="blk">' + renderBlocks(c) + '</div>' +
    '<div class="card" style="margin-top:1rem">' +
    '<button class="btn block' + (done ? ' ghost' : '') + '" type="button" data-done="' + c.no + '">' +
    (done ? '✓ 학습 완료 — 누르면 해제' : '이 사례 학습 완료로 표시') + '</button>' +
    '<div class="tiny" style="text-align:center;margin-top:.4rem">' + doneCount() + ' / ' + BOOK.caseCount + ' 사례 완료</div></div>' +
    '<div class="navrow"><button class="btn ghost" type="button" data-go="#/case/' + prev.no + '">‹ ' + prev.no + '</button>' +
    '<button class="btn ghost" type="button" data-go="#/part/' + c.part + '">목록</button>' +
    '<button class="btn ghost" type="button" data-go="#/case/' + next.no + '">' + next.no + ' ›</button></div>' +
    '<p class="foot">인터넷/서버 장애 시 서비스가 제한될 수 있습니다.</p>';
}

/* ── 화면: 프롬프트집 ────────────────────────────────────── */
let pFilter = 0;     // 0 = 전체, 1..8 = 파트, -1 = 즐겨찾기
let pQuery = '';
function promptMatches(p, q) {
  if (!q) return true;
  const hay = (p.no + ' ' + p.caseTitle + ' ' + p.label + ' ' + p.text).toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.indexOf(w) >= 0);
}
function viewPrompts() {
  const q = pQuery.trim();
  let list = PROMPTS.filter(p => (pFilter === -1 ? data.fav[p.id] : (pFilter === 0 || p.part === pFilter)));
  list = list.filter(p => promptMatches(p, q));
  const freeCount = PROMPTS.filter(p => p.part === 1).length;
  const openAll = isOpen();

  const chips = '<button class="chip" type="button" data-pfilter="0" aria-pressed="' + (pFilter === 0) + '">전체</button>' +
    PARTS.map(p => '<button class="chip" type="button" data-pfilter="' + p.no + '" aria-pressed="' + (pFilter === p.no) + '">P' + p.no + '</button>').join('') +
    '<button class="chip" type="button" data-pfilter="-1" aria-pressed="' + (pFilter === -1) + '">★ 즐겨찾기</button>';

  const rows = list.map(p => {
    const lk = lockedPrompt(p);
    const fav = !!data.fav[p.id];
    const prev = p.text.length > 78 ? p.text.slice(0, 78) + '…' : p.text;
    return '<div class="prow' + (lk ? ' lockedrow' : '') + '" data-pid="' + p.id + '">' +
      '<button class="bd" type="button" data-popen="' + p.id + '" style="background:none;text-align:left">' +
      '<span class="top"><span class="no">' + esc(p.no) + '</span>' +
      '<span class="lab">' + (p.kind === 'question' ? '다시 물은 한 줄' : esc(p.label || '프롬프트')) + '</span>' +
      (lk ? '<span class="badge lock">' + LOCK_ICON + '</span>' : '') + '</span>' +
      '<span class="tx">' + esc(prev) + '</span>' +
      '<span class="ct">' + esc(p.caseTitle) + ' · 빈칸 ' + p.slots.length + '</span></button>' +
      '<span class="act">' +
      (lk ? '' : '<button class="copybtn small" type="button" data-copy="' + p.id + '" aria-label="복사">' + CP_ICON + '<span>복사</span></button>') +
      '<button class="star' + (fav ? ' on' : '') + '" type="button" data-fav="' + p.id + '" aria-label="즐겨찾기" aria-pressed="' + fav + '">★</button>' +
      '</span></div>';
  }).join('');

  return '<div class="casehead"><div class="kick">프롬프트집</div>' +
    '<h2>책의 프롬프트 ' + BOOK.promptCount + '개, 한자리에서</h2>' +
    '<p class="muted" style="font-size:.86rem">상황으로 찾고, 빈칸을 채우고, 한 번에 복사합니다. ' +
    (openAll ? '인증된 계정 — 전체가 열려 있습니다.' : '지금은 PART 1의 ' + freeCount + '개가 열려 있습니다.') + '</p></div>' +
    '<div class="searchwrap"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
    '<input id="qPrompt" type="search" placeholder="프롬프트 검색 — 반값, 견적, 사과, 일정" value="' + esc(q) + '" aria-label="프롬프트 검색"></div>' +
    '<div class="pfilter">' + chips + '</div>' +
    '<div class="card" style="margin-top:.5rem">' +
    (list.length ? rows : '<div class="empty">조건에 맞는 프롬프트가 없습니다.<br>다른 낱말로 찾아보세요.</div>') +
    '</div>' +
    '<p class="tiny" style="text-align:center;margin-top:.5rem">' + list.length + '개 보기 · 전체 ' + PROMPTS.length + '개 (최종 프롬프트 ' + BOOK.promptCount + ' · 다시 물은 한 줄 ' + BOOK.queryCount + (BOOK.extraCount ? ' · 한 줄 프롬프트 ' + BOOK.extraCount : '') + ')</p>' +
    '<p class="foot">인터넷/서버 장애 시 서비스가 제한될 수 있습니다.</p>';
}

function openPromptSheet(pid) {
  const p = PBY[pid];
  if (!p) return;
  if (lockedPrompt(p)) { openLockSheet(p); return; }
  const lines = p.text.split('\n');
  let body = '';
  lines.forEach((ln, i) => {
    const isHead = i === 0 && /다\.$|하라\.$|마라\.$/.test(ln.trim());
    body += '<p' + (isHead ? ' class="bl"' : '') + '>' + esc(ln) + '</p>';
  });
  const slots = p.slots.length
    ? '<div class="slots" style="padding:.6rem 0 0"><div class="sh">대괄호를 내 상황으로</div>' +
      p.slots.map((s, i) => '<div class="sf"><label title="' + esc(s) + '">' + esc(s) + '</label>' +
        '<input data-slotidx="' + i + '" type="text" placeholder="' + esc(s.replace(/^\[|\]$/g, '')) + ' 넣기"></div>').join('') + '</div>'
    : '';
  sheet(p.no + ' · ' + p.caseTitle,
    '<div class="pcard" data-pid="' + pid + '" style="margin-top:0">' +
    '<div class="ph"><span class="lab">' + esc(p.label) + '</span>' +
    '<button class="copybtn" type="button" data-copy="' + pid + '">' + CP_ICON + '<span>복사</span></button></div>' +
    '<div class="pb">' + body + '</div>' + slots +
    '<div class="pfoot"><button class="copybtn" type="button" data-copy="' + pid + '">' + CP_ICON + '<span>빈칸 채워 복사</span></button>' +
    '<button class="chip" type="button" data-copyraw="' + pid + '">원문 그대로</button></div></div>' +
    '<div class="row" style="margin-top:.8rem"><button class="btn ghost sm" type="button" data-go="#/case/' + p.no + '">이 사례 학습으로</button>' +
    '<button class="chip" type="button" data-twofav="' + pid + '">★ 즐겨찾기 ' + (data.fav[pid] ? '해제' : '추가') + '</button></div>');
}

function openLockSheet(p) {
  sheet('인증하면 열립니다',
    '<p class="muted" style="font-size:.9rem">' + esc(p.no) + ' 「' + esc(p.caseTitle) + '」의 프롬프트는 PART 2~8에 있습니다. ' +
    '책을 구입한 독자의 Google 계정으로 1인 1계정 인증을 하면 전체가 열립니다.</p>' +
    '<div class="listbox" style="margin-top:.7rem"><div class="h">무료로 볼 수 있는 것</div>' +
    '<p>PART 1 「묻는 일」 15가지 — 건강검진·처방전·설명서·계약서·견적서·사기 문자·여행 일정.</p></div>' +
    '<button class="btn block" style="margin-top:.8rem" type="button" data-go="#/auth">책 구입 인증하기</button>' +
    '<button class="btn block ghost" style="margin-top:.45rem" type="button" data-go="#/part/1">무료 PART 1 보기</button>');
}

/* ── 화면: 책·인증 ──────────────────────────────────────── */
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

function viewAuth() {
  const s = AUTH;
  const open = isOpen();
  const done = doneCount();
  const account = !s.ready
    ? '<p class="muted" style="font-size:.9rem">' + (s.error ? esc(errText(s.error)) : '인증 서버에 연결하는 중…') + '</p>'
    : !s.user
      ? '<p class="muted" style="font-size:.88rem">Google 계정으로 로그인하면 인증과 학습 기록이 그 계정에 붙습니다.</p>' +
        '<button class="btn block" style="margin-top:.55rem" type="button" id="btnLogin">Google 계정으로 로그인</button>' +
        (s.error ? '<p class="tiny" style="color:var(--no);margin-top:.4rem">' + esc(errText(s.error)) + '</p>' : '')
      : '<p style="font-size:.9rem;font-weight:800">' + esc(s.user.email || '') + (s.admin ? ' · 관리자' : '') + '</p>' +
        '<div class="row" style="margin-top:.45rem">' +
        '<button class="chip" type="button" id="btnRefresh">상태 새로고침</button>' +
        '<button class="chip" type="button" id="btnLogout">로그아웃</button></div>' +
        '<p class="tiny" style="margin-top:.35rem">학습 완료 ' + done + '개' +
        (s.lastSync ? ' · 마지막 동기화 ' + new Date(s.lastSync).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '') + '</p>' +
        (s.error ? '<p class="tiny" style="color:var(--no);margin-top:.3rem">' + esc(errText(s.error)) + '</p>' : '');

  return '<div class="card">' +
    '<div class="coverbox"><img src="./cover.jpg?v=20261213g" alt="책 표지" loading="lazy">' +
    '<div class="bd"><div class="t">' + esc(BOOK.title) + '</div>' +
    '<div class="a">' + esc(BOOK.author) + ' 지음 · ' + esc(BOOK.subtitle) + '</div>' +
    '<div class="row" style="margin-top:.4rem"><span class="badge ' + (open ? 'ok' : 'lock') + '">' + (open ? (s.admin ? '관리자' : '인증됨') : '미인증') + '</span>' +
    '<span class="badge gold">PART 1 무료</span></div></div></div>' +
    '<p class="muted" style="font-size:.86rem;margin-top:.7rem">' + esc(BOOK.lead) + '</p>' +
    '<div class="stat3"><div><b>' + BOOK.caseCount + '</b><span>사례</span></div>' +
    '<div><b>' + BOOK.promptCount + '</b><span>프롬프트 복사</span></div>' +
    '<div><b>8</b><span>파트</span></div></div>' +
    '<div class="hr"></div>' + account + '</div>' +

    '<div class="card"><div class="h2">출간 안내</div>' +
    '<p class="muted" style="font-size:.88rem">교보문고 퍼플 출간 심사 중입니다 — 승인되면 구매 링크가 이 자리에 연결됩니다.</p>' +
    '<div class="listbox" style="margin-top:.5rem"><div class="h">책 정보</div>' +
    '<p>· 제목: ' + esc(BOOK.title) + ' — ' + esc(BOOK.subtitle) + '</p>' +
    '<p>· 지은이: ' + esc(BOOK.author) + ' · 신국판 · 교보 퍼플</p>' +
    '<p>· 심사 접수번호: ' + esc(BOOK.kyoboNo) + ' · 정가 ' + esc(BOOK.price) + '</p>' +
    '<p>· 구입 인증: 주문번호 제출 → 관리자 승인 또는 1회용 코드(KYJ-XXXX-XXXX)</p></div></div>' +

    (s.user && !open ? '<div class="card" style="margin-top:.7rem">' +
      '<div class="h2">1회용 코드</div>' +
      '<p class="tiny">책과 함께 받은 코드를 넣으면 바로 열립니다. 한 번만 쓸 수 있습니다.</p>' +
      '<input id="codeInput" class="txt" style="margin-top:.45rem" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="KYJ-XXXX-XXXX" aria-label="1회용 코드">' +
      '<div id="codeMsg" class="tiny" style="margin-top:.35rem"></div>' +
      '<button class="btn block" style="margin-top:.45rem" type="button" id="btnCode">코드 사용</button></div>' +

      '<div class="card" style="margin-top:.7rem"><div class="h2">구매 인증 신청</div>' +
      '<p class="tiny">구입한 책의 주문번호나 구매자명을 보내 주세요. 확인 뒤 이 계정에 인증합니다.</p>' +
      '<label class="fieldlabel" for="vendor">구매처</label>' +
      '<select id="vendor" class="txt"><option>교보문고</option><option>유페이퍼</option><option>부크크</option><option>기타</option></select>' +
      '<label class="fieldlabel" for="orderNo">주문번호 또는 구매자명</label>' +
      '<input id="orderNo" class="txt" autocomplete="off" placeholder="예: 2026121312345678">' +
      '<label class="fieldlabel" for="memo">메모 (선택)</label>' +
      '<input id="memo" class="txt" autocomplete="off" placeholder="예: 12월 13일 교보문고에서 구입">' +
      '<div id="reqMsg" class="tiny" style="margin-top:.35rem"></div>' +
      '<button class="btn block" style="margin-top:.45rem" type="button" id="btnReq">인증 신청</button>' +
      '<div id="myReqList" style="margin-top:.45rem"></div></div>' : '') +

    (s.admin ? '<div id="adminBox" class="card" style="margin-top:.7rem"><div class="h2">관리자</div>' +
      '<div class="row"><button class="btn sm" type="button" id="btnAdminLoad">신청·코드 불러오기</button>' +
      '<button class="btn sm ghost" type="button" id="btnIssue">코드 5개 발급</button></div>' +
      '<div id="adminList" style="margin-top:.6rem"></div></div>' : '') +

    '<p class="foot">종이책 교보문고(퍼플) · 전자책 유페이퍼 — 판매가 열리면 링크가 표시됩니다.<br>' +
    '기록은 본인 Google 계정에만 저장됩니다.<br>' +
    '인터넷/서버 장애 시 서비스가 제한될 수 있습니다 · <a href="mailto:kyj5705@gmail.com">문의</a></p>';
}

/* ── 인증 화면 조작 ─────────────────────────────────────── */
function bindAuth() {
  const setMsg = (id, t, bad) => {
    const el = $('#' + id);
    if (el) { el.textContent = t; el.style.color = bad ? 'var(--no)' : 'var(--ok)'; }
  };
  const bLogin = $('#btnLogin');
  if (bLogin) bLogin.onclick = async () => { bLogin.disabled = true; bLogin.textContent = '로그인 창을 여는 중…'; await login(); render(); };
  const bLogout = $('#btnLogout');
  if (bLogout) bLogout.onclick = async () => { await logout(); myReqs = null; adminData = null; render(); toast('로그아웃했습니다'); };
  const bRefresh = $('#btnRefresh');
  if (bRefresh) bRefresh.onclick = async () => { toast('상태를 새로고침합니다'); await refresh(); render(); };
  const bCode = $('#btnCode');
  if (bCode) bCode.onclick = async () => {
    const v = ($('#codeInput') || {}).value || '';
    if (!v.trim()) { setMsg('codeMsg', '코드를 넣어 주세요.', true); return; }
    bCode.disabled = true; setMsg('codeMsg', '확인 중…');
    const r = await redeemCode(v);
    bCode.disabled = false;
    if (r.ok) { setMsg('codeMsg', '인증되었습니다. 전체가 열렸습니다.'); toast('인증 완료 — PART 2~8이 열렸습니다'); render(); }
    else if (r.code === 'not-found') setMsg('codeMsg', '없는 코드입니다. 다시 확인해 주세요.', true);
    else if (r.code === 'used') setMsg('codeMsg', '이미 사용된 코드입니다.', true);
    else if (r.code === 'wrong-book') setMsg('codeMsg', '다른 책의 코드입니다.', true);
    else setMsg('codeMsg', errText(r.code), true);
  };
  const bReq = $('#btnReq');
  if (bReq) bReq.onclick = async () => {
    const orderNo = ($('#orderNo') || {}).value || '';
    if (orderNo.trim().length < 2) { setMsg('reqMsg', '주문번호나 구매자명을 적어 주세요.', true); return; }
    bReq.disabled = true; setMsg('reqMsg', '보내는 중…');
    const r = await submitRequest({ vendor: ($('#vendor') || {}).value, orderNo, memo: ($('#memo') || {}).value });
    bReq.disabled = false;
    if (r.ok) { setMsg('reqMsg', '신청을 받았습니다. 확인 뒤 이 계정에 인증합니다.'); toast('인증 신청을 보냈습니다'); loadMyReqs(); }
    else setMsg('reqMsg', errText(r.code), true);
  };
  const bAL = $('#btnAdminLoad');
  if (bAL) bAL.onclick = async () => { bAL.disabled = true; await loadAdmin(); bAL.disabled = false; };
  const bIs = $('#btnIssue');
  if (bIs) bIs.onclick = async () => {
    bIs.disabled = true;
    const r = await adminIssue(5);
    bIs.disabled = false;
    if (r.ok) { sheet('발급한 코드', '<div class="listbox">' + (r.codes.map(c => '<p style="font-weight:800;letter-spacing:.08em">' + esc(c) + '</p>').join('') || '<p>발급 실패</p>') + '</div><p class="tiny" style="margin-top:.6rem">책에 붙이거나 독자에게 전달하십시오. 한 번만 쓸 수 있습니다.</p>'); await loadAdmin(); }
    else toast(errText(r.code));
  };
  if (signedIn()) loadMyReqs();
  bindAdminList();
}
function signedIn() { return !!(AUTH && AUTH.user); }

async function loadMyReqs() {
  const r = await loadMyRequests();
  myReqs = r.items || [];
  const box = $('#myReqList');
  if (!box) return;
  if (!myReqs.length) { box.innerHTML = ''; return; }
  const ST = { pending: '확인 중', approved: '승인됨', rejected: '반려' };
  box.innerHTML = '<div class="tiny" style="font-weight:800;color:var(--ink-2);margin-top:.3rem">내 신청</div>' +
    myReqs.map(x => '<div class="tiny">· ' + esc(x.vendor || '') + ' ' + esc(x.orderNo || '') + ' — <b>' + (ST[x.status] || x.status) + '</b></div>').join('');
}
async function loadAdmin() {
  const r = await adminLoad();
  if (!r.ok) { toast(errText(r.code)); return; }
  adminData = r;
  bindAdminList();
}
function bindAdminList() {
  const box = $('#adminList');
  if (!box || !adminData) return;
  const reqs = adminData.requests || [], codes = adminData.codes || [];
  const ST = { pending: '확인 중', approved: '승인됨', rejected: '반려' };
  box.innerHTML = '<div class="tiny" style="font-weight:800;color:var(--ink-2)">신청 ' + reqs.length + '건 · 코드 ' + codes.length + '개</div>' +
    (reqs.length ? reqs.map(x => '<div class="listbox" style="margin-top:.4rem"><p style="font-size:.84rem"><b>' + esc(x.email || '') + '</b></p>' +
      '<p style="font-size:.8rem">' + esc(x.vendor || '') + ' · ' + esc(x.orderNo || '') + ' · ' + (ST[x.status] || x.status) + '</p>' +
      (x.status === 'pending' ? '<div class="row" style="margin-top:.35rem"><button class="btn sm" type="button" data-approve="' + x.id + '">승인</button>' +
        '<button class="btn sm ghost" type="button" data-reject="' + x.id + '">반려</button></div>' : '') + '</div>').join('')
      : '<p class="tiny" style="margin-top:.3rem">신청이 없습니다.</p>') +
    (codes.length ? '<div class="tiny" style="margin-top:.5rem;font-weight:800;color:var(--ink-2)">코드</div>' +
      codes.map(c => '<div class="tiny">· ' + esc(c.id) + (c.used ? ' (사용됨)' : ' (미사용)') + '</div>').join('') : '');
  box.querySelectorAll('[data-approve]').forEach(b => {
    b.onclick = async () => { b.disabled = true; const r = await adminDecide(b.dataset.approve, 'approved'); toast(r.ok ? '승인했습니다' : errText(r.code)); await loadAdmin(); };
  });
  box.querySelectorAll('[data-reject]').forEach(b => {
    b.onclick = async () => { b.disabled = true; const r = await adminDecide(b.dataset.reject, 'rejected'); toast(r.ok ? '반려했습니다' : errText(r.code)); await loadAdmin(); };
  });
}

/* ── 화면: 검색 ──────────────────────────────────────────── */
function searchResults(q) {
  const w = q.trim().toLowerCase();
  if (!w) return { cases: [], prompts: [] };
  const words = w.split(/\s+/).filter(Boolean);
  const hit = t => words.every(x => String(t || '').toLowerCase().indexOf(x) >= 0);
  const cases = CASES.filter(c => {
    if (hit(c.no) || hit(c.title) || hit(c.goal)) return true;
    return c.blocks.some(b => (b.t === 'sec' && (hit(b.title) || hit(b.h))) || (b.t === 'p' && hit(String(b.h).replace(/<[^>]+>/g, ''))) ||
      (b.t === 'note' && hit(String(b.h).replace(/<[^>]+>/g, ''))));
  });
  const prompts = PROMPTS.filter(p => promptMatches(p, w));
  return { cases, prompts };
}
function viewSearch(q) {
  const r = searchResults(q);
  const caseRows = r.cases.map(c => {
    const lk = lockedCase(c);
    return '<button class="caseitem" type="button" data-go="#/case/' + c.no + '">' +
      '<span class="no">' + esc(c.no) + '</span><span class="bd"><span class="t">' + esc(c.title) + '</span>' +
      (c.goal ? '<span class="g">' + esc(c.goal) + '</span>' : '') + '</span>' +
      (lk ? '<span class="lk">' + LOCK_ICON + '</span>' : '<span class="arw" style="color:var(--ink-3)">›</span>') + '</button>';
  }).join('');
  const promptRows = r.prompts.slice(0, 20).map(p => {
    const lk = lockedPrompt(p);
    return '<button class="caseitem" type="button" data-popen="' + p.id + '">' +
      '<span class="no">' + esc(p.no) + '</span><span class="bd"><span class="t">' +
      esc(p.text.slice(0, 60) + (p.text.length > 60 ? '…' : '')) + '</span>' +
      '<span class="g">' + esc(p.caseTitle) + '</span></span>' +
      (lk ? '<span class="lk">' + LOCK_ICON + '</span>' : '<span class="ck">복사</span>') + '</button>';
  }).join('');
  return '<div class="searchwrap"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
    '<input id="qPage" type="search" value="' + esc(q) + '" placeholder="사례·프롬프트 검색"></div>' +
    '<div class="grouplab">사례 ' + r.cases.length + '건</div>' +
    '<div class="card">' + (caseRows || '<div class="empty">맞는 사례가 없습니다.</div>') + '</div>' +
    (r.prompts.length ? '<div class="grouplab">프롬프트 ' + r.prompts.length + '건</div><div class="card">' + promptRows + '</div>' : '') +
    '<p class="foot">인터넷/서버 장애 시 서비스가 제한될 수 있습니다.</p>';
}

/* ── 렌더 ───────────────────────────────────────────────── */
function render() {
  const { seg, q } = parseHash();
  const tab = tabOf(seg);
  let html = '', title = '학습', kicker = '프롬프트는 한 번에 끝나지 않는다', back = false;

  if (tab === 'learn') {
    if (seg[0] === 'part') { html = viewPart(Number(seg[1])); title = 'PART ' + seg[1] + ' · ' + (PART[seg[1]] ? PART[seg[1]].name : ''); back = true; }
    else if (seg[0] === 'case') { const c = BY[seg[1]]; html = viewCase(seg[1]); title = c ? c.no + ' · ' + c.title : '사례'; back = true; }
    else if (seg[0] === 'search') { html = viewSearch(q.q || ''); title = '검색'; back = true; }
    else { html = viewHome(); title = '학습'; }
  } else if (tab === 'prompts') {
    html = viewPrompts(); title = '프롬프트집';
  } else {
    html = viewAuth(); title = '책·인증';
  }

  app.innerHTML = html;
  $('#abTitle').textContent = title;
  $('#abKicker').textContent = kicker;
  $('#btnBack').hidden = !back;
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === tab)));
  document.querySelectorAll('.mgrid').forEach(g => { if (g.textContent.trim()) g.style.marginTop = '.55rem'; });

  if (tab === 'auth') bindAuth();

  const qh = $('#qHome'), qp = $('#qPrompt'), qg = $('#qPage');
  const onSearch = el => {
    if (!el) return;
    el.addEventListener('input', () => {
      const v = el.value.trim();
      if (el.id === 'qHome' || el.id === 'qPage') {
        clearTimeout(el._t);
        el._t = setTimeout(() => { if (v) go('#/search?q=' + encodeURIComponent(v)); }, 260);
      } else {
        pQuery = v; clearTimeout(el._t);
        el._t = setTimeout(() => { render(); const nx = $('#qPrompt'); if (nx) { nx.focus(); nx.setSelectionRange(nx.value.length, nx.value.length); } }, 240);
      }
    });
    if (el.id !== 'qPrompt') {
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && el.value.trim()) go('#/search?q=' + encodeURIComponent(el.value.trim())); });
    }
  };
  onSearch(qh); onSearch(qp); onSearch(qg);
  window.scrollTo({ top: 0 });
}

/* ── 전역 클릭 ──────────────────────────────────────────── */
document.addEventListener('click', e => {
  const t = e.target;
  const nav = t.closest('[data-go]');
  if (nav) { go(nav.dataset.go); return; }
  const cp = t.closest('[data-copy]');
  if (cp) { doCopy(cp); return; }
  const raw = t.closest('[data-copyraw]');
  if (raw) {
    const p = PBY[raw.dataset.copyraw];
    if (!p) return;
    if (lockedPrompt(p)) { openLockSheet(p); return; }
    writeClip(p.text).then(ok => {
      if (!ok) { toast('복사하지 못했습니다. 직접 선택해 복사해 주세요.'); return; }
      toast('원문 그대로 복사했습니다');
      raw.classList.add('done');
      setTimeout(() => raw.classList.remove('done'), 1600);
    });
    return;
  }
  const popen = t.closest('[data-popen]');
  if (popen) { openPromptSheet(popen.dataset.popen); return; }
  const fav = t.closest('[data-fav]');
  if (fav) {
    const id = fav.dataset.fav;
    if (data.fav[id]) delete data.fav[id]; else data.fav[id] = Date.now();
    store.set('data', data); save({ fav: data.fav });
    toast(data.fav[id] ? '즐겨찾기에 담았습니다' : '즐겨찾기에서 뺐습니다');
    render(); return;
  }
  const tf = t.closest('[data-twofav]');
  if (tf) {
    const id = tf.dataset.twofav;
    if (data.fav[id]) delete data.fav[id]; else data.fav[id] = Date.now();
    store.set('data', data); save({ fav: data.fav });
    toast(data.fav[id] ? '즐겨찾기에 담았습니다' : '즐겨찾기에서 뺐습니다');
    tf.textContent = '★ 즐겨찾기 ' + (data.fav[id] ? '해제' : '추가');
    return;
  }
  const zm = t.closest('[data-zoom]');
  if (zm) {
    sheet('도판 크게 보기', '<figure style="text-align:center"><img src="' + esc(zm.dataset.zoom) +
      '" alt="" style="max-width:100%;border-radius:.6rem"></figure>' +
      '<p class="tiny" style="margin-top:.5rem;text-align:center">' + esc((zm.querySelector('figcaption') || {}).textContent || '') + '</p>');
    return;
  }
  const pf = t.closest('[data-pfilter]');
  if (pf) { pFilter = Number(pf.dataset.pfilter); render(); return; }
  const dn = t.closest('[data-done]');
  if (dn) {
    const no = dn.dataset.done;
    if (data.done[no]) delete data.done[no]; else data.done[no] = Date.now();
    store.set('data', data); save({ done: data.done });
    toast(data.done[no] ? '학습 완료로 표시했습니다' : '완료 표시를 해제했습니다');
    render(); return;
  }
});

$('#btnBack').addEventListener('click', () => {
  if (history.length > 1) history.back();
  else go('#/home');
});
document.querySelectorAll('.tab').forEach(tb => {
  tb.addEventListener('click', () => {
    const tab = tb.dataset.tab;
    closeSheet();
    go(tab === 'learn' ? '#/home' : '#/' + tab);
  });
});
window.addEventListener('hashchange', render);

/* ── 시작 ───────────────────────────────────────────────── */
applyTheme();
let lastOpenState = null;
onAuth(() => {
  applyTheme();
  const now = isOpen();
  const changedOpen = lastOpenState !== null && lastOpenState !== now;
  lastOpenState = now;
  if (changedOpen || tabOf(parseHash().seg) === 'auth') render();
});
render();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
