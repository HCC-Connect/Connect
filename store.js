// Data layer. "cloud" = Firebase (syncs between devices, works offline and
// catches up when signal returns). "local" = this device only (IndexedDB).
const FB = 'https://www.gstatic.com/firebasejs/12.11.0/';
const COLS = ['fields', 'visits', 'photos', 'members'];
const plain = o => JSON.parse(JSON.stringify(o)); // Firestore rejects undefined values

export async function createStore(cfg) {
  return cfg?.firebase?.apiKey ? cloud(cfg) : local();
}

/* ---------------- this device only ---------------- */
async function local() {
  const db = await new Promise((ok, no) => {
    const r = indexedDB.open('fieldscout', 1);
    r.onupgradeneeded = () => COLS.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const run = (s, mode, fn) => new Promise((ok, no) => {
    const t = db.transaction(s, mode), q = fn(t.objectStore(s));
    t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error);
  });
  const subs = {};
  const emit = async c => { const all = await run(c, 'readonly', s => s.getAll()); (subs[c] || []).forEach(cb => cb(all, { fromCache: false, hasPendingWrites: false })); };
  return {
    mode: 'local',
    start(onUser) { onUser({ email: '', local: true, isOwner: true, verified: true }); },
    subscribe(c, cb) { (subs[c] = subs[c] || []).push(cb); emit(c); return () => {}; },
    put(c, o) { return run(c, 'readwrite', s => s.put(plain(o))).then(() => emit(c)); },
    del(c, id) { return run(c, 'readwrite', s => s.delete(id)).then(() => emit(c)); },
    getPhoto: id => run('photos', 'readonly', s => s.get(id)),
    putPhoto: p => run('photos', 'readwrite', s => s.put(p)),
    delPhoto: id => run('photos', 'readwrite', s => s.delete(id)),
    pending: async () => true
  };
}

/* ---------------- Firebase ---------------- */
async function cloud(cfg) {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')
  ]);
  const app = initializeApp(cfg.firebase);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }
  const owner = (cfg.ownerEmail || '').trim().toLowerCase();
  const S = {
    mode: 'cloud',
    onError: null,
    start(onUser) {
      A.onAuthStateChanged(auth, u => onUser(u ? { email: u.email, uid: u.uid, verified: u.emailVerified, isOwner: !owner || (u.email || '').toLowerCase() === owner } : null));
    },
    signIn: (e, p) => A.signInWithEmailAndPassword(auth, e.trim(), p),
    async signUp(e, p) { const c = await A.createUserWithEmailAndPassword(auth, e.trim(), p); await A.sendEmailVerification(c.user); return c; },
    resend: () => A.sendEmailVerification(auth.currentUser),
    reset: e => A.sendPasswordResetEmail(auth, e.trim()),
    async refresh() { const u = auth.currentUser; if (!u) return false; await u.reload(); await u.getIdToken(true); return auth.currentUser.emailVerified; },
    signOut: () => A.signOut(auth),
    subscribe(c, cb, err) {
      return F.onSnapshot(F.collection(db, c), { includeMetadataChanges: true },
        s => cb(s.docs.map(d => ({ ...d.data(), id: d.id })), s.metadata), err);
    },
    // Writes are not awaited: offline, they only resolve when the server confirms.
    put(c, o) { F.setDoc(F.doc(db, c, o.id), plain(o)).catch(e => S.onError?.(e, c)); return Promise.resolve(); },
    del(c, id) { F.deleteDoc(F.doc(db, c, id)).catch(e => S.onError?.(e, c)); return Promise.resolve(); },
    async getPhoto(id) {
      try { const s = await F.getDoc(F.doc(db, 'photos', id)); return s.exists() ? s.data() : null; }
      catch { try { const s = await F.getDocFromCache(F.doc(db, 'photos', id)); return s.exists() ? s.data() : null; } catch { return null; } }
    },
    putPhoto(p) { F.setDoc(F.doc(db, 'photos', p.id), p).catch(e => S.onError?.(e)); return Promise.resolve(); },
    delPhoto(id) { F.deleteDoc(F.doc(db, 'photos', id)).catch(() => {}); return Promise.resolve(); },
    pending: () => F.waitForPendingWrites(db)
  };
  return S;
}
