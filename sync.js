const V = 'https://www.gstatic.com/firebasejs/12.0.0/';
const { initializeApp } = await import(V + 'firebase-app.js');
const A = await import(V + 'firebase-auth.js');
const F = await import(V + 'firebase-firestore.js');

const app = initializeApp({
  apiKey: "AIzaSyDNSIqOhyCp55Po4m6MPDuwGPES-qWUxc8",
  authDomain: "gianpanita-ffbfa.firebaseapp.com",
  projectId: "gianpanita-ffbfa",
  storageBucket: "gianpanita-ffbfa.firebasestorage.app",
  messagingSenderId: "6811985554",
  appId: "1:6811985554:web:20eee3e3b638074778284b"
});
const auth = A.getAuth(app);
const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
const COLS = ['products', 'sales', 'expenses', 'agenda'];
const last = { config: '' }, ready = new Set();
const $ = s => document.querySelector(s);
const msg = t => { $('#lmsg').textContent = t; };
const fail = e => { $('#login').style.display = 'flex'; msg('Error: ' + (e.code || e.message)); };

// Escribe solo lo que cambió. El stock se suma o resta, así dos celulares no se pisan.
window.sync = () => {
  if (ready.size < 5) return;
  const ops = [];
  for (const c of COLS) {
    const seen = new Set();
    for (const item of window.S[c]) {
      const id = String(item.id), json = JSON.stringify(item), old = last[c][id];
      seen.add(id);
      if (json === old) continue;
      const data = JSON.parse(json), ref = F.doc(db, c, id);
      if (old && c === 'products') {
        const before = JSON.parse(old);
        data.stock = F.increment(data.stock - before.stock);
        for (const k in before) if (!(k in data)) data[k] = F.deleteField();
        ops.push(b => b.set(ref, data, { merge: true }));
      } else ops.push(b => b.set(ref, data));
      last[c][id] = json;
    }
    for (const id in last[c]) if (!seen.has(id)) { ops.push(b => b.delete(F.doc(db, c, id))); delete last[c][id]; }
  }
  const config = JSON.stringify({ prov: window.S.prov || {}, min: window.S.min ?? 2 });
  if (config !== last.config) { last.config = config; ops.push(b => b.set(F.doc(db, 'meta', 'config'), JSON.parse(config))); }
  while (ops.length) { const b = F.writeBatch(db); ops.splice(0, 400).forEach(f => f(b)); b.commit().catch(fail); }
};

let pending = false;
const typing = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
function refresh() {
  if (ready.size < 5) return;
  $('#login').style.display = 'none';
  if (typing()) pending = true; else window.render();
}
document.addEventListener('focusout', () => setTimeout(() => { if (pending && !typing()) { pending = false; window.render(); } }, 200));

function listen() {
  for (const c of COLS) {
    last[c] = {};
    F.onSnapshot(F.collection(db, c), snap => {
      const list = snap.docs.map(d => d.data()).sort((a, b) => a.id - b.id);
      window.S[c] = list;
      last[c] = Object.fromEntries(list.map(x => [String(x.id), JSON.stringify(x)]));
      ready.add(c); refresh();
    }, fail);
  }
  F.onSnapshot(F.doc(db, 'meta', 'config'), d => {
    const data = d.data() || { prov: {}, min: 2 };
    Object.assign(window.S, data);
    last.config = JSON.stringify({ prov: data.prov, min: data.min });
    ready.add('config'); refresh();
  }, fail);
}

let started = false;
A.onAuthStateChanged(auth, user => {
  $('#lbtn').hidden = !!user;
  msg(user ? 'Cargando datos…' : 'Entrá con la cuenta del negocio.');
  if (user && !started) { started = true; listen(); }
});
$('#lbtn').onclick = () => A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(fail);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
