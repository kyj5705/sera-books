/* ── 세라북스 6과목 공통 — 채널 감지 · Play 인앱결제(full_unlock) ──────────
   웹 채널(QR·브라우저): 2026-12-13 지시대로 로그인·인증 없이 전체 공개 유지.
   Play 채널(?store=play 또는 TWA android-app:// referrer): 첫 장 무료,
   나머지는 전체 잠금 해제(₩9,900, 비소모성 full_unlock) 구매·복원 후 열린다.
   코드 입력 UI는 Play 채널에 두지 않는다(웹 현행 유지).
   acknowledge를 하지 않으면 3일 후 자동 환불되므로 구매·복원 양쪽에서 확인한다.
   구매 기록: 기기 localStorage 120일 + Google 로그인 시 Firestore
   users/{uid}.<과목>.purchase 에 토큰 기록(영어 브릿지 방식).
   구 패키지(referrer로만 감지되고 Digital Goods를 쓸 수 없는 경우)는
   결제가 불가능하므로 잠그지 않는다 — 결제 패키지(?store=play)부터 잠금 적용.
   ───────────────────────────────────────────────────────────────────────── */
const IAP_SKU = 'full_unlock';
const SUBJECTS = ['korean', 'math', 'science', 'social', 'history', 'english'];
const SUBJECT = (() => {
  const seg = (location.pathname || '').split('/').filter(Boolean);
  const hit = seg.find(s => SUBJECTS.includes(s));
  return hit || (window.CFG && window.CFG.field) || 'korean';
})();

let storeParam = null, isTwa = false;
try {
  storeParam = new URLSearchParams(location.search).get('store');
  isTwa = (document.referrer || '').indexOf('android-app://') === 0;
} catch (e) { /* 감지 실패 시 웹 채널 */ }
const CHANNEL = (storeParam === 'play' || isTwa) ? 'play' : 'web';
const STRICT_PLAY = storeParam === 'play';   // 결제 패키지 시작 URL
window.__CHANNEL__ = CHANNEL;

const CACHE_KEY = SUBJECT + '.v1.iap';
function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return (c && c.sku === IAP_SKU && c.at && (Date.now() - c.at) < 1000 * 60 * 60 * 24 * 120) ? c : null;
  } catch (e) { return null; }
}
function writeCache(token) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ sku: IAP_SKU, token: token || '', at: Date.now() })); } catch (e) {}
}

export const state = {
  ready: true, user: null, auth: CHANNEL !== 'play', admin: false,
  error: '', busy: false, lastSync: 0,
  channel: CHANNEL, iapOwned: false, iapPrice: null,
  buyBusy: false, buyError: '', billingAvailable: null
};
const subs = [];
function emit() { state.auth = isOpen(); subs.forEach(f => { try { f(state); } catch (e) {} }); }
export function onChange(fn) { subs.push(fn); try { fn(state); } catch (e) {} }
export function isOpen() {
  if (CHANNEL !== 'play') return true;
  if (state.iapOwned || readCache()) return true;
  if (!STRICT_PLAY && state.billingAvailable === false) return true;  // 구 패키지 폴백
  return false;
}
export function isAdminEmail() { return false; }
export function cachedOpenFor() { return isOpen(); }

/* ── Firebase (Play 채널에서만, 구매 기록용 선택 로그인) ─────────────── */
const FV = '13.4.0';
const firebaseConfig = {
  apiKey: ['AIzaSyBpBW6HZ', 'pHmAAFEuzWQ7', 'WSH2jXCNbO2dHE'].join(''),
  authDomain: 'sera-idioms-app.firebaseapp.com',
  projectId: 'sera-idioms-app',
  storageBucket: 'sera-idioms-app.firebasestorage.app',
  messagingSenderId: '20169850267',
  appId: '1:20169850267:web:64cc34b458d0563821b53e'
};
let A = null, db = null, M = null, fbLoading = null, pendingToken = null;

function loadFirebase() {
  if (M) return Promise.resolve(true);
  if (fbLoading) return fbLoading;
  fbLoading = (async () => {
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
      try { await authMod.getRedirectResult(A); } catch (e) {}
      authMod.onAuthStateChanged(A, user => {
        state.user = user ? { uid: user.uid, name: user.displayName, email: user.email } : null;
        emit();
        if (user) syncPurchaseRecord(user);
      });
      return true;
    } catch (e) { fbLoading = null; return false; }
  })();
  return fbLoading;
}

async function recordPurchase(token) {
  if (!A || !A.currentUser || !M) { pendingToken = token || pendingToken; return; }
  const u = A.currentUser;
  const purchase = { sku: IAP_SKU, token: token || '', at: M.fsMod.serverTimestamp() };
  try {
    await M.fsMod.updateDoc(M.fsMod.doc(db, 'users', u.uid), {
      [SUBJECT + '.purchase']: purchase, updatedAt: M.fsMod.serverTimestamp()
    });
  } catch (e) {
    try {
      await M.fsMod.setDoc(M.fsMod.doc(db, 'users', u.uid), {
        email: u.email || '', name: u.displayName || '',
        [SUBJECT]: { purchase }, updatedAt: M.fsMod.serverTimestamp()
      }, { merge: true });
    } catch (e2) { /* 기록 실패해도 Play 구매 자체가 복원 근거 */ }
  }
}

async function syncPurchaseRecord(user) {
  try {
    const snap = await M.fsMod.getDoc(M.fsMod.doc(db, 'users', user.uid));
    const d = snap.exists() ? snap.data() : null;
    const p = d && d[SUBJECT] && d[SUBJECT].purchase;
    if (p && p.sku === IAP_SKU && !state.iapOwned) {
      state.iapOwned = true; writeCache(p.token || '');
    }
    state.lastSync = Date.now();
    if (pendingToken !== null || state.iapOwned) {
      const c = readCache();
      await recordPurchase(pendingToken || (c && c.token) || '');
      pendingToken = null;
    }
  } catch (e) { /* 서버 확인 실패 시 기기·Play 복원에 맡긴다 */ }
  emit();
}

export async function login() {
  if (CHANNEL !== 'play') return { ok: true };
  if (!(await loadFirebase())) { state.error = 'sdk'; emit(); return { ok: false, code: 'sdk' }; }
  const provider = new M.authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try { await M.authMod.signInWithPopup(A, provider); return { ok: true }; }
  catch (e) {
    const code = (e && e.code) || 'error';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      try { await M.authMod.signInWithRedirect(A, provider); return { ok: true }; }
      catch (e2) { state.error = (e2 && e2.code) || code; emit(); return { ok: false, code: state.error }; }
    }
    state.error = code; emit(); return { ok: false, code };
  }
}
export async function logout() {
  if (A && M) { try { await M.authMod.signOut(A); } catch (e) {} }
  state.user = null; emit();   // Play 구매는 계정·기기에 남아 잠금이 풀린 상태 유지
  return { ok: true };
}
export async function refresh() {
  if (CHANNEL === 'play') await restorePurchases(false);
  return { ok: true };
}
export async function clearCloud() { return { ok: true }; }
export async function submitRequest() { return { ok: true }; }
export async function loadMyRequests() { return { ok: true, items: [] }; }
export async function redeemCode() { return { ok: true }; }
export async function adminLoad() { return { ok: false, code: 'not-admin' }; }
export async function adminDecide() { return { ok: false, code: 'not-admin' }; }
export async function adminIssue() { return { ok: false, code: 'not-admin' }; }

/* ── Play 인앱결제 (Digital Goods API, 영어 브릿지 구현 이식) ─────────── */
async function iapService() {
  if (!window.getDigitalGoodsService) return null;
  try { return await window.getDigitalGoodsService('https://play.google.com/billing'); }
  catch (e) { return null; }
}
function formatIapPrice(price) {
  if (!price || price.value == null) return null;
  const v = Number(price.value);
  if (!isFinite(v)) return null;
  return price.currency === 'KRW' ? '₩' + v.toLocaleString('ko-KR') : price.currency + ' ' + v;
}
async function loadIapPrice() {
  const service = await iapService();
  if (!service) return;
  try {
    const details = await service.getDetails([IAP_SKU]);
    const formatted = details && details[0] ? formatIapPrice(details[0].price) : null;
    if (formatted && formatted !== state.iapPrice) { state.iapPrice = formatted; emit(); }
  } catch (e) { /* 기본 표시(₩9,900) 유지 */ }
}
function applyPurchaseUnlock(token) {
  state.iapOwned = true;
  writeCache(token);
  recordPurchase(token);
  emit();
}
export async function buyFullUnlock() {
  if (state.buyBusy) return { ok: false };
  state.buyBusy = true; state.buyError = ''; emit();
  try {
    const service = await iapService();
    if (!service) throw new Error('이 환경에서는 Google Play 결제를 사용할 수 없습니다. Play 스토어에서 설치한 앱에서 다시 시도해 주세요.');
    state.billingAvailable = true;
    let price = { currency: 'KRW', value: '9900' };
    try {
      const details = await service.getDetails([IAP_SKU]);
      if (details && details[0] && details[0].price) price = details[0].price;
    } catch (e) { /* 상품 조회 실패 시 기본 가격으로 결제창을 연다 */ }
    const request = new PaymentRequest(
      [{ supportedMethods: 'https://play.google.com/billing', data: { sku: IAP_SKU } }],
      { total: { label: '전체 잠금 해제', amount: { currency: price.currency, value: String(price.value) } } });
    const response = await request.show();
    const token = response.details && response.details.purchaseToken;
    await response.complete('success');
    if (token && !(response.details && response.details.acknowledged)) {
      try { await service.acknowledge(token, 'onetime'); }
      catch (e) { /* 다음 실행 때 복원 과정에서 다시 확인한다 */ }
    }
    applyPurchaseUnlock(token);
    state.buyBusy = false; emit();
    return { ok: true };
  } catch (e) {
    if (!(e && e.name === 'AbortError'))
      state.buyError = (e && e.message) || '결제에 실패했습니다. 다시 시도해 주세요.';
    state.buyBusy = false; emit();
    return { ok: false };
  }
}
export async function restorePurchases(manual) {
  const service = await iapService();
  if (!service) {
    state.billingAvailable = false;
    if (manual) state.buyError = '이 환경에서는 Google Play 구매 내역을 확인할 수 없습니다. Play 스토어에서 설치한 앱에서 다시 시도해 주세요.';
    emit();
    return { ok: false };
  }
  state.billingAvailable = true;
  try {
    const purchases = await service.listPurchases();
    const owned = (purchases || []).find(x => x.itemId === IAP_SKU);
    if (owned) {
      if (!owned.acknowledged) {
        try { await service.acknowledge(owned.purchaseToken, 'onetime'); } catch (e) { /* 무시 */ }
      }
      applyPurchaseUnlock(owned.purchaseToken);
      state.buyError = '';
    } else if (manual) {
      state.buyError = '이 Google 계정에서 구매 내역을 찾지 못했습니다. 구매할 때 쓴 계정으로 Play 스토어에 로그인되어 있는지 확인해 주세요.';
    }
  } catch (e) {
    if (manual) state.buyError = '구매 내역을 확인하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  }
  emit();
  return { ok: state.iapOwned };
}

window.SeraAuth = {
  state, onChange, isOpen, isAdminEmail, login, logout, refresh, clearCloud,
  submitRequest, loadMyRequests, redeemCode, buyFullUnlock, restorePurchases
};

if (CHANNEL === 'play') {
  if (readCache()) state.iapOwned = true;
  state.auth = isOpen();
  restorePurchases(false);
  loadIapPrice();
  loadFirebase();   // 로그인 상태면 구매 기록 동기화(선택 로그인)
}
