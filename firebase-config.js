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
