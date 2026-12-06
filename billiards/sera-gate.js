/* ── 하위 장 잠금 — 책을 구입하지 않은 독자가 주소로 바로 들어와도 안내 ─────
   인증 전에는 본문을 가리고 이 안내판을 띄운다. 인증되면 본문이 그대로 열린다.
   공통 모듈은 빌드할 때 같은 버전(?v=…)을 달아 부른다(버전이 섞이지 않도록).
   ───────────────────────────────────────────────────────────────────── */
import { state, onChange, isOpen, cachedOpenFor, login, logout, refresh,
         submitRequest, loadMyRequests, redeemCode } from './sera-auth.js?v=20261206h';

const UPAPER = 'https://kyj5705.upaper.kr/content/1230502';
const root = document.getElementById('seraGate');
if (root) {
  const meta = {
    ch: root.getAttribute('data-ch') || '',
    title: root.getAttribute('data-title') || ''
  };
  let lastSig = '';

  const ERR = {
    'auth/popup-closed-by-user': '로그인 창을 닫으셨습니다. 다시 시도해 주세요.',
    'auth/cancelled-popup-request': '로그인 창이 취소되었습니다. 다시 시도해 주세요.',
    'auth/popup-blocked': '브라우저가 로그인 창을 막았습니다. 한 번 더 눌러 주세요.',
    'auth/disallowed-useragent': '카카오톡·인스타그램 같은 앱 안에서는 구글 로그인이 막혀 있습니다. 오른쪽 위 ⋯ 메뉴에서 "다른 브라우저로 열기"를 눌러 크롬·사파리에서 다시 시도해 주세요.',
    'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
    'auth/unauthorized-domain': '이 주소에서는 로그인이 아직 허용되지 않았습니다.',
    'auth/operation-not-allowed': '구글 로그인 설정이 완료되지 않았습니다.',
    'permission-denied': '보안 규칙 때문에 저장이 막혔습니다. 잠시 뒤 다시 시도해 주세요.',
    'unavailable': '지금은 서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.',
    'sdk': '인증 서버를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'
  };
  function errText(c) { return ERR[c] || '문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function unlock() {
    root.hidden = true;
    root.innerHTML = '';
    document.documentElement.classList.remove('gate-hold');
  }
  function lock() {
    root.hidden = false;
    document.documentElement.classList.add('gate-hold');
    render();
  }

  /* 인증 서버 응답이 늦거나 신호가 약할 때 — 이미 인증한 기기면 아래에서 연다 */

  function head(html) {
    return '<div class="ghead"><div class="gin">' +
      '<div class="gbrand">그림과 QR로 끝내는 3쿠션 시스템</div>' +
      '<h1>🔒 ' + esc(meta.ch) + ' ' + esc(meta.title) + '</h1><p>' + html + '</p></div></div>';
  }

  function bodyHTML() {
    const s = state;
    let h = '<div class="gwrap">';
    h += '<div class="card">' +
      '<div class="sec">이 장은 책을 구입하신 독자에게 열립니다</div>' +
      '<p class="auth-note">4장 <b>파이브 앤 하프 계산기</b>는 로그인 없이 무료로 보실 수 있습니다. ' +
      '5장부터는 <b>Google 계정 인증</b>을 한 번 하시면 폰·PC 어디서나 열립니다.</p>' +
      '<a class="btn btn-gold btn-block" href="' + UPAPER + '" target="_blank" rel="noopener">유페이퍼에서 전자책 구입 — 11,000원 →</a>' +
      '<p class="auth-note" style="margin-top:.4rem">종이책은 교보문고(퍼플)에서 출간 준비 중입니다.</p>' +
      '</div>';

    if (!s.ready) {
      h += '<div class="card"><p class="auth-note">' +
        (s.error ? esc(errText(s.error)) : '인증 서버에 연결하는 중입니다…') + '</p></div>';
      h += '<p class="btns"><a class="btna" href="../">‹ 장 목록</a><a class="btna" href="../ch04/">4장 무료 체험</a></p>';
      return h + '</div>';
    }

    if (!s.user) {
      h += '<div class="card"><div class="sec">책을 사셨다면 — Google 계정으로 인증</div>' +
        '<p class="auth-note">로그인한 그 계정에 인증이 붙습니다. 다른 사람은 쓸 수 없습니다.</p>' +
        '<button class="btn btn-primary btn-block" id="gLogin" type="button">Google 계정으로 로그인</button>' +
        (s.error ? '<div class="code-msg bad">' + esc(errText(s.error)) + '</div>' : '') + '</div>';
    } else {
      h += '<div class="card"><div class="sec">' + esc(s.user.email || '') + ' 계정으로 로그인됨</div>' +
        '<p class="auth-note">아직 이 계정에 인증이 없습니다. 아래 <b>1회용 코드</b>를 넣으시거나 ' +
        '<b>구매 인증 신청</b>을 보내 주세요. 확인되면 이 계정에 인증이 들어갑니다.</p>' +
        '<div class="set-row" style="border-top:0"><button class="chip" id="gRefresh" type="button">인증 상태 새로고침</button>' +
        '<button class="chip" id="gLogout" type="button">로그아웃</button></div>' +
        (s.error ? '<div class="code-msg bad">' + esc(errText(s.error)) + '</div>' : '') + '</div>';

      h += '<div class="card"><div class="sec">1회용 코드가 있다면</div>' +
        '<p class="auth-note">직접 구입·강의·증정으로 받은 코드를 넣으세요. 한 번 쓰면 이 계정에만 열립니다.</p>' +
        '<input id="gCode" class="code-input" type="text" autocomplete="off" autocapitalize="characters" ' +
        'spellcheck="false" placeholder="KYJ-XXXX-XXXX" aria-label="1회용 코드">' +
        '<div class="code-msg" id="gMsg" role="status" aria-live="polite"></div>' +
        '<button class="btn btn-primary btn-block" id="gUse" type="button">코드 사용</button></div>';

      h += '<details class="card"><summary>구매 인증 신청 — 주문번호로 열기</summary>' +
        '<p class="auth-note">구입한 책의 주문번호(또는 구매자명)를 보내 주세요. 확인 후 이 계정에 인증을 넣어 드립니다.</p>' +
        '<label class="f" for="gVendor">구매처</label>' +
        '<select id="gVendor" class="theme-select"><option>유페이퍼</option><option>교보문고</option><option>기타</option></select>' +
        '<label class="f" for="gOrder">주문번호 또는 구매자명</label>' +
        '<input id="gOrder" class="code-input" type="text" style="letter-spacing:0" autocomplete="off" placeholder="예: 2026120612345678">' +
        '<label class="f" for="gMemo">메모 (선택)</label>' +
        '<input id="gMemo" class="code-input" type="text" style="letter-spacing:0" autocomplete="off" placeholder="예: 12월 6일 구입">' +
        '<div class="code-msg" id="gReqMsg" role="status" aria-live="polite"></div>' +
        '<button class="btn btn-primary btn-block" id="gSend" type="button">인증 신청하기</button>' +
        '<div id="gMyReq"></div></details>';
    }

    h += '<p class="btns"><a class="btna" href="../">‹ 장 목록</a><a class="btna" href="../ch04/">4장 무료 체험</a></p>';
    h += '<p class="fr" style="text-align:center">문의 <a href="mailto:kyj5705@gmail.com">kyj5705@gmail.com</a></p>';
    return h + '</div>';
  }

  function render() {
    if (isOpen()) { unlock(); return; }
    root.hidden = false;                      // 잠금 안내판을 보여 준다(정적으로 hidden 로 두었으므로)
    document.documentElement.classList.add('gate-hold');
    // 입력하던 코드·주문번호는 다시 그려도 남긴다
    const old = { gCode: '', gOrder: '', gMemo: '', gVendor: '', focus: '' };
    ['gCode', 'gOrder', 'gMemo', 'gVendor'].forEach(id => {
      const el = root.querySelector('#' + id);
      if (el) old[id] = el.value;
    });
    old.focus = (document.activeElement && document.activeElement.id) || '';

    root.innerHTML = head('책을 구입하신 독자에게 열리는 장입니다.') + bodyHTML();
    bind();

    ['gCode', 'gOrder', 'gMemo', 'gVendor'].forEach(id => {
      const el = root.querySelector('#' + id);
      if (el && old[id]) el.value = old[id];
    });
    if (old.focus && root.querySelector('#' + old.focus)) {
      try { root.querySelector('#' + old.focus).focus(); } catch (e) {}
    }
  }
  function signature() {
    return [state.ready, state.auth, state.admin, state.error,
            (state.user && state.user.email) || ''].join('|');
  }

  function bind() {
    const q = s => root.querySelector(s);
    const lg = q('#gLogin');
    if (lg) lg.addEventListener('click', () => { lg.disabled = true; lg.textContent = '로그인 창을 여는 중…'; login(); });
    const rf = q('#gRefresh');
    if (rf) rf.addEventListener('click', () => { rf.disabled = true; rf.textContent = '확인 중…'; refresh(); });
    const lo = q('#gLogout');
    if (lo) lo.addEventListener('click', () => logout());
    const ci = q('#gCode');
    const use = q('#gUse');
    if (use) use.addEventListener('click', async () => {
      const msg = q('#gMsg');
      const id = (ci.value || '').trim();
      if (!id) { msg.className = 'code-msg bad'; msg.textContent = '코드를 입력해 주세요.'; ci.focus(); return; }
      use.disabled = true; use.textContent = '확인 중…';
      const r = await redeemCode(id);
      use.disabled = false; use.textContent = '코드 사용';
      if (r.ok) {
        msg.className = 'code-msg good';
        msg.textContent = '인증이 완료되었습니다. 이제 이 장이 열립니다.';
      } else if (r.code === 'used') {
        msg.className = 'code-msg bad'; msg.textContent = '이미 사용된 코드입니다. 다른 코드를 확인해 주세요.';
      } else if (r.code === 'not-found') {
        msg.className = 'code-msg bad'; msg.textContent = '그런 코드가 없습니다. 코드를 다시 확인해 주세요.';
      } else if (r.code === 'wrong-book') {
        msg.className = 'code-msg bad'; msg.textContent = '다른 책의 코드입니다. 3쿠션 시스템 코드를 넣어 주세요.';
      } else {
        msg.className = 'code-msg bad'; msg.textContent = errText(r.code);
      }
    });
    if (ci) ci.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (use) use.click(); } });

    const send = q('#gSend');
    if (send) send.addEventListener('click', async () => {
      const msg = q('#gReqMsg');
      const order = (q('#gOrder').value || '').trim();
      if (order.length < 2) { msg.className = 'code-msg bad'; msg.textContent = '주문번호나 구매자명을 적어 주세요.'; q('#gOrder').focus(); return; }
      send.disabled = true; send.textContent = '보내는 중…';
      const r = await submitRequest({
        vendor: q('#gVendor').value, orderNo: order, memo: (q('#gMemo').value || '').trim()
      });
      send.disabled = false; send.textContent = '인증 신청하기';
      if (r.ok) {
        msg.className = 'code-msg good';
        msg.textContent = '신청이 접수되었습니다. 확인 후 인증되면 이 장이 자동으로 열립니다.';
        q('#gOrder').value = ''; q('#gMemo').value = '';
        loadMine();
      } else {
        msg.className = 'code-msg bad'; msg.textContent = errText(r.code);
      }
    });
    loadMine();
  }

  async function loadMine() {
    const into = root.querySelector('#gMyReq');
    if (!into || !state.user) return;
    const r = await loadMyRequests();
    if (!r.ok || !r.items.length) { into.innerHTML = ''; return; }
    const N = { pending: '확인 중', approved: '승인됨', rejected: '반려' };
    into.innerHTML = '<div class="fld" style="margin-top:.5rem">내 신청</div>' + r.items.slice(0, 3).map(x =>
      '<div class="req-row"><span>' + esc(x.vendor || '') + ' · ' + esc(x.orderNo || '') + '</span>' +
      '<span class="pill ' + esc(x.status) + '">' + esc(N[x.status] || x.status) + '</span></div>').join('');
  }

  onChange(function () {
    if (isOpen()) { unlock(); return; }
    const sig = signature();
    if (sig === lastSig) return;
    lastSig = sig;
    render();
  });

  // 첫 화면 — 아직 상태가 없으면 잠금 안내를 바로 그린다
  lastSig = signature();
  if (isOpen()) unlock(); else render();

  // 서버 응답이 오래 걸리고 이 기기에 인증 사본이 있으면 연다
  // 로그인은 되었는데 서버 응답이 늦는 경우 — 그 계정으로 인증한 적 있는 기기면 연다
  setTimeout(function () { if (!state.ready && state.user && cachedOpenFor(state.user.uid)) unlock(); }, 6000);
}
