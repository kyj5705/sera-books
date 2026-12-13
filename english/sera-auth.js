/* ── 세라북스 독자 웹앱 공통 — 로그인·정품 인증 없이 누구나 바로 이용 ───────
   2026-12-13 지시: 코드 관리·주문번호 인증·로그인 잠금을 모두 걷어내고
   QR만 찍으면 전체 단원이 열리게 한다. 이 파일은 그 자리를 지키는 자리표시자로,
   Firebase(Auth·Firestore)를 전혀 부르지 않는다. 학습 기록(진도·오답 노트·
   즐겨찾기)은 이 기기의 localStorage 에만 저장된다.
   app.js 가 예전에 쓰던 함수 이름은 그대로 남겨 두어 화면 코드가 깨지지 않는다.
   ───────────────────────────────────────────────────────────────────────── */
export const state = { ready: true, user: null, auth: true, admin: false, error: '', busy: false, lastSync: 0 };
const subs = [];
function emit() { subs.forEach(f => { try { f(state); } catch (e) {} }); }
export function onChange(fn) { subs.push(fn); try { fn(state); } catch (e) {} }
export function isOpen() { return true; }              // 모든 단원·문항이 열려 있다
export function isAdminEmail() { return false; }
export function cachedOpenFor() { return true; }
export async function login() { return { ok: true }; }
export async function logout() { return { ok: true }; }
export async function refresh() { return { ok: true }; }
export async function clearCloud() { return { ok: true }; }
export async function submitRequest() { return { ok: true }; }
export async function loadMyRequests() { return { ok: true, items: [] }; }
export async function redeemCode() { return { ok: true }; }
export async function adminLoad() { return { ok: false, code: 'not-admin' }; }
export async function adminDecide() { return { ok: false, code: 'not-admin' }; }
export async function adminIssue() { return { ok: false, code: 'not-admin' }; }
window.SeraAuth = { state, onChange, isOpen, isAdminEmail, login, logout, refresh, clearCloud,
  submitRequest, loadMyRequests, redeemCode };
