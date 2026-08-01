// ============================================================
// auth-guard.js — protects every internal page
// Handles: local Admin username/password login, 1-minute auto-lock,
// single active session enforcement (via Firestore), logout,
// change-password, and sidebar active-link highlighting.
//
// NOTE: This site has ONE fixed Admin account. There is no
// Firebase Authentication involved — the username/password are
// checked locally in the browser against a value stored in
// localStorage (so the admin can change it later from the
// "Change Password" button in the topbar). Default login:
//   Username: Admin123
//   Password: admin123
// ============================================================

const IDLE_LIMIT_MS = 60 * 1000; // 1 minute, per flowchart Detail B
const CREDS_KEY = 'hs_admin_creds';
const DEFAULT_CREDS = { username: 'Admin123', password: 'admin123' };

let idleTimer = null;
let sessionUnsub = null;
let localSessionToken = sessionStorage.getItem('hs_session_token') || null;

function genToken(){
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/* -------------------- Credentials (local, changeable) -------------------- */
function getCredentials(){
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (raw) return JSON.parse(raw);
  } catch(e){}
  localStorage.setItem(CREDS_KEY, JSON.stringify(DEFAULT_CREDS));
  return { ...DEFAULT_CREDS };
}

function checkLogin(username, password){
  const creds = getCredentials();
  return username === creds.username && password === creds.password;
}

function changeCredentials(currentPassword, newUsername, newPassword){
  const creds = getCredentials();
  if (currentPassword !== creds.password){
    throw new Error('Current password is incorrect.');
  }
  const updated = {
    username: (newUsername || '').trim() || creds.username,
    password: (newPassword || '').trim() || creds.password
  };
  localStorage.setItem(CREDS_KEY, JSON.stringify(updated));
  return updated;
}

/* -------------------- Lock overlay -------------------- */
function buildLockOverlay(){
  if (document.getElementById('lockOverlay')) return;
  const el = document.createElement('div');
  el.id = 'lockOverlay';
  el.className = 'lock-overlay';
  el.innerHTML = `
    <div class="splash-seal" style="width:100px;height:100px;margin-bottom:22px;">
      <div class="seal-face"><img src="logo.png" alt="Haseeb School"></div>
      <div class="seal-face back"><img src="logo.png" alt="Haseeb School"></div>
    </div>
    <h2 style="color:#fff;">Session Locked</h2>
    <p style="color:#B5D4F4;max-width:320px;">1 minute of inactivity was detected. Please sign in again to continue.</p>
    <button class="btn btn-primary" id="lockReloginBtn" style="margin-top:16px;">Go to Login</button>
  `;
  document.body.appendChild(el);
  document.getElementById('lockReloginBtn').addEventListener('click', doAutoLock);
}

function doAutoLock(){
  clearTimeout(idleTimer);
  if (sessionUnsub) sessionUnsub();
  sessionStorage.removeItem('hs_session_token');
  sessionStorage.removeItem('hs_last_activity');
  sessionStorage.removeItem('hs_logged_in');
  window.location.href = 'admin-login.html?locked=1';
}

function resetIdleTimer(){
  sessionStorage.setItem('hs_last_activity', Date.now().toString());
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    const overlay = document.getElementById('lockOverlay');
    if (overlay) overlay.classList.add('show');
    setTimeout(doAutoLock, 900);
  }, IDLE_LIMIT_MS);
}

function armActivityListeners(){
  ['click','keydown','mousemove','scroll','touchstart'].forEach(evt=>{
    window.addEventListener(evt, resetIdleTimer, { passive:true });
  });
  resetIdleTimer();
}

/* -------------------- Single active session (Firestore) -------------------- */
async function claimSingleSession(){
  // Single fixed Admin account → one shared session doc. Any other
  // open tab/device that logs in afterwards will overwrite the token,
  // and this tab will see the mismatch and get signed out.
  const existing = sessionStorage.getItem('hs_session_token');
  const lastActivity = Number(sessionStorage.getItem('hs_last_activity') || 0);
  const withinIdleWindow = existing && (Date.now() - lastActivity) < IDLE_LIMIT_MS;

  const ref = doc(db, 'sessions', 'admin');

  if (withinIdleWindow) {
    localSessionToken = existing;
  } else {
    localSessionToken = genToken();
    sessionStorage.setItem('hs_session_token', localSessionToken);
  }

  try {
    await setDoc(ref, {
      token: localSessionToken,
      updatedAt: serverTimestamp()
    }, { merge: true });

    sessionUnsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) return;
      const remoteToken = snap.data().token;
      if (remoteToken && localSessionToken && remoteToken !== localSessionToken) {
        sessionStorage.removeItem('hs_session_token');
        sessionStorage.removeItem('hs_logged_in');
        window.location.href = 'admin-login.html?kicked=1';
      }
    });
  } catch(e){
    // If Firestore session tracking fails (e.g. rules/network), the
    // rest of the site should still work — just without the
    // "single active session" guarantee.
    console.error('Session tracking unavailable:', e);
  }
}

/* -------------------- Topbar user pill -------------------- */
function renderTopbarUser(){
  const pill = document.querySelector('[data-session-pill]');
  if (!pill) return;
  const creds = getCredentials();
  const initial = (creds.username || 'A').charAt(0).toUpperCase();
  pill.innerHTML = `
    <div class="avatar">${initial}</div>
    <div>
      <div style="font-weight:600;color:var(--ink)">${creds.username}</div>
      <div>Administrator</div>
    </div>
    <button class="btn btn-outline btn-sm" id="changePassBtn" style="margin-left:10px;">Change Password</button>
    <button class="btn btn-outline btn-sm" id="logoutBtn" style="margin-left:6px;">Logout</button>
  `;
  document.getElementById('logoutBtn').addEventListener('click', () => {
    clearTimeout(idleTimer);
    if (sessionUnsub) sessionUnsub();
    sessionStorage.removeItem('hs_session_token');
    sessionStorage.removeItem('hs_last_activity');
    sessionStorage.removeItem('hs_logged_in');
    window.location.href = 'admin-login.html';
  });
  document.getElementById('changePassBtn').addEventListener('click', () => {
    const current = prompt('Enter your CURRENT password to continue:');
    if (current === null) return;
    const newUsername = prompt('New username (leave blank to keep it the same):', creds.username);
    if (newUsername === null) return;
    const newPassword = prompt('New password (leave blank to keep it the same):');
    if (newPassword === null) return;
    try {
      changeCredentials(current, newUsername, newPassword);
      showToast('Login details updated. Use them next time you sign in.', 'success');
      renderTopbarUser();
    } catch(err){
      showToast(err.message, 'error');
    }
  });
}

function highlightActiveNav(){
  const current = window.location.pathname.split('/').pop() || 'dashboard.html';
  document.querySelectorAll('.nav-link').forEach(a => {
    if (a.getAttribute('href') === current) a.classList.add('active');
  });
  const toggle = document.querySelector('.menu-toggle');
  const sidebar = document.querySelector('.sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  function openSidebar(){
    if (sidebar) sidebar.classList.add('open');
    if (backdrop) backdrop.classList.add('show');
  }
  function closeSidebar(){
    if (sidebar) sidebar.classList.remove('open');
    if (backdrop) backdrop.classList.remove('show');
  }

  if (toggle && sidebar){
    toggle.addEventListener('click', () => {
      sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
    });
  }
  if (backdrop){
    backdrop.addEventListener('click', closeSidebar);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSidebar();
  });
  // Close the menu automatically after picking a link, so it
  // doesn't stay open covering the next page.
  document.querySelectorAll('.nav-link').forEach(a => {
    a.addEventListener('click', closeSidebar);
  });
}

/**
 * Call on every protected page. Resolves once the local Admin login
 * has been verified, or redirects to the login screen if not logged in.
 */
function requireAuth(){
  buildLockOverlay();
  return new Promise((resolve) => {
    const loggedIn = sessionStorage.getItem('hs_logged_in') === '1';
    if (!loggedIn){
      window.location.href = 'admin-login.html';
      return;
    }
    claimSingleSession().finally(() => {
      armActivityListeners();
      renderTopbarUser();
      highlightActiveNav();
      document.querySelectorAll('.app-shell').forEach(el => el.classList.add('ready'));
      resolve({ username: getCredentials().username });
    });
  });
}

function showToast(message, type = ''){
  let toast = document.getElementById('appToast');
  if (!toast){
    toast = document.createElement('div');
    toast.id = 'appToast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.className = 'toast show ' + type;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 3200);
}
