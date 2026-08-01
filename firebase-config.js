// ============================================================
// Firebase configuration — Haseeb School Management System
// Plain classic script (NOT an ES module) — this is on purpose so
// the whole site also works by double-clicking index.html directly,
// with no local server needed. It uses the Firebase "compat" SDK
// (loaded via <script> tags in each HTML page's <head>) and exposes
// a small set of helper functions with the same names/shapes as the
// modern Firestore SDK, so the rest of the code (data.js,
// auth-guard.js, etc.) didn't need to change.
//
// Login itself does NOT use Firebase Authentication — see
// auth-guard.js for the local Admin username/password gate.
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyCkmloNDpeYJyzWFygscZ2KFTqYuG97KkE",
  authDomain: "haseebschool-5a53d.firebaseapp.com",
  projectId: "haseebschool-5a53d",
  storageBucket: "haseebschool-5a53d.firebasestorage.app",
  messagingSenderId: "79903238827",
  appId: "1:79903238827:web:a8d5ed2a959a00253ce5ee"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

/* ---- OFFLINE SUPPORT ----------------------------------------------
   Turns on Firestore's built-in offline cache (stored in the
   browser's IndexedDB). Once a page has been opened at least once
   while online, Firestore keeps a local copy of whatever it read —
   after that, if the internet or Wi-Fi goes down, pages like
   Defaulter List / Fee Slip / Dashboard can still be OPENED and READ
   from that local copy instead of failing.
   Any *new* data entry (Save/Add/Pay buttons) still needs internet —
   see isOnline()/watchOnlineStatus() below, used on form pages to
   block saving and show a clear message instead of a silent failure.
   synchronizeTabs lets multiple tabs of the site share one cache. */
try {
  db.enablePersistence({ synchronizeTabs: true }).catch(err => {
    if (err.code === 'failed-precondition') {
      console.warn('Offline cache: already enabled in another tab.');
    } else if (err.code === 'unimplemented') {
      console.warn('Offline cache: this browser does not support it.');
    } else {
      console.warn('Offline cache could not start:', err);
    }
  });
} catch (e) {
  console.warn('Offline cache setup failed:', e);
}

/** True if the browser currently has a network connection. */
function isOnline(){
  return navigator.onLine;
}

/** Small red banner at the top of the page shown while offline. */
function renderOfflineBanner(){
  if (document.getElementById('offlineBanner')) return;
  const bar = document.createElement('div');
  bar.id = 'offlineBanner';
  bar.textContent = '⚠ No internet connection — showing saved (cached) data. New entries cannot be saved until you are back online.';
  bar.style.cssText = 'position:sticky;top:0;z-index:50;background:#D8434F;color:#fff;text-align:center;' +
    'font-size:13px;font-weight:600;padding:8px 12px;';
  document.body.prepend(bar);
}
function removeOfflineBanner(){
  const bar = document.getElementById('offlineBanner');
  if (bar) bar.remove();
}
function watchOnlineStatus(){
  if (!isOnline()) renderOfflineBanner();
  window.addEventListener('online', removeOfflineBanner);
  window.addEventListener('offline', renderOfflineBanner);
}
document.addEventListener('DOMContentLoaded', watchOnlineStatus);

/**
 * Call this as the very first line inside a form's submit handler:
 *   if (blockIfOffline()) return;
 * Shows a toast and stops the save when there is no internet, instead
 * of letting Firestore silently queue the write for later (which is
 * confusing for a non-technical user — they'd think it saved).
 */
function blockIfOffline(){
  if (isOnline()) return false;
  if (typeof showToast === 'function'){
    showToast('No internet connection — cannot save right now. Please connect to Wi-Fi/data and try again.', 'error');
  } else {
    alert('No internet connection — cannot save right now.');
  }
  return true;
}

/* ---- Small shim so the rest of the app can use the same
   collection()/doc()/addDoc()/... style calls it already used ---- */

function collection(_db, name){
  return _db.collection(name);
}

function doc(_db, collectionName, docId){
  return _db.collection(collectionName).doc(docId);
}

function addDoc(colRef, data){
  return colRef.add(data);
}

function setDoc(docRef, data, options){
  return docRef.set(data, options || {});
}

function wrapSnap(snap){
  return {
    id: snap.id,
    exists: () => snap.exists,
    data: () => snap.data()
  };
}

function getDoc(docRef){
  return docRef.get().then(wrapSnap);
}

function getDocs(queryOrColRef){
  return queryOrColRef.get();
}

function updateDoc(docRef, data){
  return docRef.update(data);
}

function deleteDoc(docRef){
  return docRef.delete();
}

function where(field, op, value){
  return { type: 'where', field, op, value };
}

function orderBy(field, dir){
  return { type: 'orderBy', field, dir: dir || 'asc' };
}

function query(colRef, ...clauses){
  let q = colRef;
  clauses.forEach(c => {
    if (c.type === 'where') q = q.where(c.field, c.op, c.value);
    else if (c.type === 'orderBy') q = q.orderBy(c.field, c.dir);
  });
  return q;
}

function onSnapshot(ref, callback){
  return ref.onSnapshot(snap => {
    callback(snap && snap.docs !== undefined ? snap : wrapSnap(snap));
  });
}

function serverTimestamp(){
  return firebase.firestore.FieldValue.serverTimestamp();
}
