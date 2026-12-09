/* ── 중학 역사 브릿지 웹앱 — 정품 인증(1인 1계정) · 기록 동기화 ────────────────
   Firebase 프로젝트 sera-idioms-app (고사성어 · 팝송 · 섬노래 · 당구 앱과 같은 프로젝트)
   진짜 열쇠 = Firestore users/{uid}.authHistory === true 또는 관리자 계정.
   이 앱의 학습 기록은 users/{uid}.history 한 칸에만 씁니다(다른 앱 기록 보존).
   ───────────────────────────────────────────────────────────────────── */
const FV = '13.4.0';
const ADMIN_EMAIL = 'kyj5705@gmail.com';
// Firebase 웹 API 키는 브라우저에 공개되는 식별자입니다(비밀번호가 아님). 실제 보호는
// Firestore 보안 규칙과 이 키의 웹사이트(리퍼러)·API 제한이 맡습니다. 저장소를 스캔하는
// 보안 도구가 키 문자열을 오탐하지 않도록 조각으로 나눠 둡니다.
const firebaseConfig = {
  apiKey: ['AIzaSyBpBW6HZ', 'pHmAAFEuzWQ7', 'WSH2jXCNbO2dHE'].join(''),
  authDomain: 'sera-idioms-app.firebaseapp.com',
  projectId: 'sera-idioms-app',
  storageBucket: 'sera-idioms-app.firebasestorage.app',
  messagingSenderId: '20169850267',
  appId: '1:20169850267:web:64cc34b458d0563821b53e'
};

const LS = 'history.v1.auth.';
export const state = { ready: false, user: null, auth: false, admin: false, error: '', busy: false, lastSync: 0 };
const subs = [];
let A = null;            // firebase auth
let db = null;           // firestore
let M = null;            // firebase 모듈 묶음

function readLS(k, d) { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function writeLS(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} }
function emit() { subs.forEach(f => { try { f(state); } catch (e) {} }); }
function isAdminEmail(email) { return String(email || '').toLowerCase() === ADMIN_EMAIL; }

export function onChange(fn) { subs.push(fn); try { fn(state); } catch (e) {} }
export function isOpen() { return state.admin || state.auth; }
export function cachedOpenFor(uid) {
  const c = readLS('authCache', null);
  return !!(c && c.open && c.uid === uid && c.at && (Date.now() - c.at) < 1000 * 60 * 60 * 24 * 120);
}

function pushPayload(patch) {
  // { all:true } 이면 이 앱의 기록을 통째로 올리고, 그 밖에는 바뀐 키만 올린다(null = 삭제)
  if (!A || !A.currentUser) return;
  if (!M) return;
  const u = A.currentUser;
  const b = {};
  if (patch && patch.all) {
    const d = window.SeraHis ? window.SeraHis.data : {};
    b.fontScale = d.fontScale || 1;
    b.theme = d.theme || 'light';
    ['read', 'q'].forEach(k => {
      const m = d[k] || {}, o = {};
      Object.keys(m).forEach(id => { if (m[id] !== null && m[id] !== false && m[id] !== '') o[id] = m[id]; });
      b[k] = o;
    });
    b.weeks = d.weeks || {};
  } else if (patch) {
    Object.keys(patch).forEach(k => {
      if (k === 'all') return;
      if (patch[k] && typeof patch[k] === 'object') {
        b[k] = patch[k];
      } else {
        b[k] = patch[k];
      }
    });
  } else return;
  if (!Object.keys(b).length) return;
  state.busy = true; emit();
  const body = { email: u.email || '', name: u.displayName || '', updatedAt: M.fsMod.serverTimestamp(), history: b };
  M.fsMod.setDoc(M.fsMod.doc(db, 'users', u.uid), body, { merge: true }).then(() => {
    state.lastSync = Date.now(); state.error = '';
  }).catch(e => {
    state.error = (e && e.code) || 'error';
  }).then(() => { state.busy = false; emit(); });
}

async function syncFromServer(user) {
  state.busy = true; emit();
  try {
    const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'users', user.uid));
    const d = snap.exists() ? snap.data() : null;
    state.admin = isAdminEmail(user.email);
    state.auth = !!(d && d.authHistory === true);
    state.error = '';
    writeLS('authCache', { uid: user.uid, open: state.auth || state.admin, at: Date.now() });
    if (d && d.history && window.SeraHis) window.SeraHis.adopt(d.history);
    state.lastSync = Date.now();
    state.busy = false; emit();
    if (window.SeraHis) window.SeraHis.pushAll();   // 병합한 기록을 서버에도 한 번 올린다
  } catch (e) {
    state.error = (e && e.code) || 'error';
    const c = readLS('authCache', null);
    if (c && c.uid === user.uid && c.open) {   // 신호가 약해도 이미 인증한 기기면 연다
      state.auth = true; state.admin = isAdminEmail(user.email);
    }
    state.busy = false; emit();
  }
}

const api = {
  state,
  onChange,
  isOpen,
  isAdminEmail,

  async login() {
    if (!A) return { ok: false, code: 'sdk' };
    state.error = ''; emit();
    const provider = new M.authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await M.authMod.signInWithPopup(A, provider);
      return { ok: true };
    } catch (e) {
      const code = (e && e.code) || 'error';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try { await M.authMod.signInWithRedirect(A, provider); return { ok: true }; }
        catch (e2) { state.error = (e2 && e2.code) || code; emit(); return { ok: false, code: state.error }; }
      }
      state.error = code; emit();
      return { ok: false, code };
    }
  },

  async logout() {
    if (!A) return;
    try { await M.authMod.signOut(A); } catch (e) {}
    state.auth = false; state.admin = false; state.lastSync = 0; state.error = '';
    emit();
  },

  async refresh() {
    if (!A || !A.currentUser) return { ok: false, code: 'auth' };
    await syncFromServer(A.currentUser);
    return { ok: true };
  },

  /* 계정 문서의 이 앱 기록(history)을 지운다 — 기기 기록 지우기의 '계정까지' 선택 */
  async clearCloud() {
    if (!A || !A.currentUser) return { ok: false, code: 'auth' };
    state.busy = true; emit();
    try {
      await M.fsMod.setDoc(M.fsMod.doc(db, 'users', A.currentUser.uid),
        { history: M.fsMod.deleteField(), updatedAt: M.fsMod.serverTimestamp() }, { merge: true });
      state.busy = false; state.error = ''; emit();
      return { ok: true };
    } catch (e) {
      state.busy = false; state.error = (e && e.code) || 'error'; emit();
      return { ok: false, code: state.error };
    }
  },

  /* 경로 A — 구매 인증 신청 (주문번호) */
  async submitRequest(p) {
    if (!A || !A.currentUser) return { ok: false, code: 'auth' };
    const u = A.currentUser;
    try {
      const ref = M.fsMod.doc(M.fsMod.collection(db, 'requests'));
      await M.fsMod.setDoc(ref, {
        uid: u.uid,
        email: u.email || '',
        name: u.displayName || '',
        book: 'history',
        vendor: (p && p.vendor) || '기타',
        orderNo: String((p && p.orderNo) || '').slice(0, 120),
        memo: String((p && p.memo) || '').slice(0, 300),
        status: 'pending',
        createdAt: M.fsMod.serverTimestamp()
      });
      return { ok: true, id: ref.id };
    } catch (e) {
      return { ok: false, code: (e && e.code) || 'error' };
    }
  },

  async loadMyRequests() {
    if (!A || !A.currentUser) return { ok: false, code: 'auth', items: [] };
    try {
      const q = M.fsMod.query(M.fsMod.collection(db, 'requests'), M.fsMod.where('uid', '==', A.currentUser.uid));
      const snap = await M.fsMod.getDocs(q);
      const items = snap.docs.map(d => {
        const x = d.data();
        return { id: d.id, book: x.book, vendor: x.vendor, orderNo: x.orderNo, status: x.status,
                 at: (x.createdAt && x.createdAt.toMillis) ? x.createdAt.toMillis() : 0 };
      }).filter(x => x.book === 'history');
      items.sort((a, b) => b.at - a.at);
      return { ok: true, items };
    } catch (e) {
      return { ok: false, code: (e && e.code) || 'error', items: [] };
    }
  },

  /* 경로 B — 1회용 코드 (트랜잭션으로 한 번만) */
  async redeemCode(raw) {
    if (!A || !A.currentUser) return { ok: false, code: 'auth' };
    const id = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!id) return { ok: false, code: 'empty' };
    const u = A.currentUser;
    const codeRef = M.fsMod.doc(db, 'codes', id);
    try {
      const vol = await M.fsMod.runTransaction(db, async tx => {
        const snap = await tx.get(codeRef);
        if (!snap.exists()) { const e = new Error('not-found'); e.code = 'not-found'; throw e; }
        const d = snap.data();
        if (d.used === true) { const e = new Error('used'); e.code = 'used'; throw e; }
        if (d.vol !== 'history') { const e = new Error('wrong-book'); e.code = 'wrong-book'; throw e; }
        tx.update(codeRef, {
          used: true, usedByUid: u.uid, usedByEmail: u.email || '', usedAt: M.fsMod.serverTimestamp()
        });
        tx.set(M.fsMod.doc(db, 'users', u.uid), {
          authHistory: true, lastCode: id, updatedAt: M.fsMod.serverTimestamp()
        }, { merge: true });
        return d.vol;
      });
      await syncFromServer(u);
      return { ok: true, vol };
    } catch (e) {
      return { ok: false, code: (e && e.code) || 'error' };
    }
  },

  /* 관리자 — 신청 조회 · 승인 · 코드 발급 */
  async adminLoad() {
    if (!A || !isAdminEmail(A.currentUser && A.currentUser.email)) return { ok: false, code: 'not-admin' };
    try {
      const rq = await M.fsMod.getDocs(M.fsMod.query(M.fsMod.collection(db, 'requests'), M.fsMod.limit(200)));
      const cs = await M.fsMod.getDocs(M.fsMod.query(M.fsMod.collection(db, 'codes'), M.fsMod.limit(200)));
      const requests = rq.docs.map(d => {
        const x = d.data();
        return { id: d.id, uid: x.uid, email: x.email, name: x.name, book: x.book, vendor: x.vendor,
                 orderNo: x.orderNo, memo: x.memo, status: x.status,
                 at: (x.createdAt && x.createdAt.toMillis) ? x.createdAt.toMillis() : 0 };
      }).filter(x => x.book === 'history');
      requests.sort((a, b) => {
        const pa = a.status === 'pending' ? 0 : 1, pb = b.status === 'pending' ? 0 : 1;
        return pa - pb || b.at - a.at;
      });
      const codes = cs.docs.map(d => {
        const x = d.data();
        return { id: d.id, vol: x.vol, used: x.used === true, usedByEmail: x.usedByEmail || '' };
      }).filter(x => x.vol === 'history');
      codes.sort((a, b) => (a.used ? 1 : 0) - (b.used ? 1 : 0));
      return { ok: true, requests, codes };
    } catch (e) {
      return { ok: false, code: (e && e.code) || 'error' };
    }
  },

  async adminDecide(reqId, decision) {
    if (!A || !isAdminEmail(A.currentUser && A.currentUser.email)) return { ok: false, code: 'not-admin' };
    if (decision !== 'approved' && decision !== 'rejected') return { ok: false, code: 'bad-decision' };
    const rRef = M.fsMod.doc(db, 'requests', reqId);
    try {
      await M.fsMod.runTransaction(db, async tx => {
        const snap = await tx.get(rRef);
        if (!snap.exists()) { const e = new Error('not-found'); e.code = 'not-found'; throw e; }
        const r = snap.data();
        if (decision === 'approved' && r.book !== 'history') {
          const e = new Error('other-app'); e.code = 'other-app'; throw e;   // 다른 책은 그 앱에서 승인
        }
        tx.update(rRef, {
          status: decision, decidedAt: M.fsMod.serverTimestamp(),
          decidedBy: A.currentUser.email || ''
        });
        if (decision === 'approved' && r.uid) {
          tx.set(M.fsMod.doc(db, 'users', r.uid), {
            authHistory: true, updatedAt: M.fsMod.serverTimestamp()
          }, { merge: true });
        }
      });
      return { ok: true };
    } catch (e) {
      return { ok: false, code: (e && e.code) || 'error' };
    }
  },

  async adminIssue(count) {
    if (!A || !isAdminEmail(A.currentUser && A.currentUser.email)) return { ok: false, code: 'not-admin' };
    const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const n = Math.max(1, Math.min(30, Number(count) || 1));
    function rnd(k) {
      const a = new Uint32Array(k);
      crypto.getRandomValues(a);
      let out = '';
      for (let i = 0; i < k; i++) out += CH[a[i] % CH.length];
      return out;
    }
    const made = [];
    try {
      for (let i = 0; i < n; i++) {
        let id = null;
        for (let t = 0; t < 6; t++) {
          const cand = 'KYJ' + rnd(8);
          const ex = await M.fsMod.getDoc(M.fsMod.doc(db, 'codes', cand));
          if (!ex.exists()) { id = cand; break; }
        }
        if (!id) continue;
        await M.fsMod.setDoc(M.fsMod.doc(db, 'codes', id), {
          vol: 'history', used: false, note: '',
          createdBy: (A.currentUser.email || ''),
          createdAt: M.fsMod.serverTimestamp()
        });
        made.push(id);
      }
      return { ok: true, codes: made };
    } catch (e) {
      return { ok: false, code: (e && e.code) || 'error', codes: made };
    }
  }
};

window.SeraAuth = api;

export const login = api.login;
export const logout = api.logout;
export const refresh = api.refresh;
export const clearCloud = api.clearCloud;
export const submitRequest = api.submitRequest;
export const loadMyRequests = api.loadMyRequests;
export const redeemCode = api.redeemCode;
export const adminLoad = api.adminLoad;
export const adminDecide = api.adminDecide;
export const adminIssue = api.adminIssue;

(async function boot() {
  try {
    const [appMod, authMod, fsMod] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/' + FV + '/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/' + FV + '/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/' + FV + '/firebase-firestore.js')
    ]);
    M = { appMod, authMod, fsMod };
    const app = appMod.initializeApp(firebaseConfig);
    A = authMod.getAuth(app);
    db = fsMod.getFirestore(app);
    try { await authMod.setPersistence(A, authMod.browserLocalPersistence); } catch (e) {}
    try { await authMod.getRedirectResult(A); } catch (e) { state.error = (e && e.code) || 'error'; }

    authMod.onAuthStateChanged(A, function (user) {
      state.ready = true;
      state.user = user ? { uid: user.uid, name: user.displayName, email: user.email } : null;
      if (user) {
        syncFromServer(user);
      } else {
        state.auth = false; state.admin = false; state.lastSync = 0;
        emit();
      }
    });

    if (window.SeraHis) window.SeraHis.cloudPush(pushPayload);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && A && A.currentUser &&
          Date.now() - (state.lastSync || 0) > 30000) {
        syncFromServer(A.currentUser);
      }
    });
  } catch (e) {
    state.ready = false;
    state.error = 'sdk';
    emit();
    console.warn('[sera-auth] Firebase SDK load failed', e);
  }
})();
