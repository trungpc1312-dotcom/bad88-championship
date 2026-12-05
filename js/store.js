// Data layer. Firebase (realtime, shared) when configured; otherwise a local
// demo store in localStorage so the app works before Firebase is set up.
import { firebaseConfig, TOURNAMENT_ID } from './firebase-config.js';
import { seedState } from './seed.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2';

// Test mode (?test in the URL): never touches Firebase, uses its own local keys.
// Used by automated tests and preview builds so real tournament data stays safe.
export const IS_TEST = (() => { try { return new URLSearchParams(location.search).has('test'); } catch { return false; } })();
const PREFIX = IS_TEST ? 'bad88-test' : 'bad88-demo';
const LOCAL_KEY = `${PREFIX}-${TOURNAMENT_ID}`;
const LOCAL_LOG = `${PREFIX}-log-${TOURNAMENT_ID}`;

function setPath(obj, path, value) {
  const parts = path.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (o[parts[i]] === undefined || o[parts[i]] === null) o[parts[i]] = {};
    o = o[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (value === undefined) delete o[last];
  else o[last] = value;
}

function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
}

const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function localStore() {
  let state = JSON.parse(safeGet(LOCAL_KEY) || 'null') || seedState();
  let logs = JSON.parse(safeGet(LOCAL_LOG) || '[]');
  const subs = new Set();
  const logSubs = new Set();
  const save = () => {
    safeSet(LOCAL_KEY, JSON.stringify(state));
    safeSet(LOCAL_LOG, JSON.stringify(logs));
    subs.forEach((cb) => cb(copy(state)));
    logSubs.forEach((cb) => cb([...logs]));
  };
  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_KEY || e.key === LOCAL_LOG) {
      state = JSON.parse(safeGet(LOCAL_KEY) || 'null') || seedState();
      logs = JSON.parse(safeGet(LOCAL_LOG) || '[]');
      subs.forEach((cb) => cb(copy(state)));
      logSubs.forEach((cb) => cb([...logs]));
    }
  });
  return {
    mode: 'local',
    subscribe(cb) { subs.add(cb); cb(copy(state)); return () => subs.delete(cb); },
    subscribeLog(cb) { logSubs.add(cb); cb([...logs]); return () => logSubs.delete(cb); },
    // Local writes are saved at once: nothing ever waits to be sent.
    subscribePending(cb) { cb(false); return () => {}; },
    // Values are deep-copied so state, history entries and the caller's objects never alias.
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) setPath(state, k, v === DELETE ? undefined : copy(v));
      save();
    },
    async replaceAll(next) { state = copy(next); save(); },
    async log(entry) { logs.unshift({ ...copy(entry), at: Date.now() }); logs = logs.slice(0, 300); save(); },
    async clearLog() { logs = []; save(); },
  };
}

export const DELETE = Symbol('delete');

let onWriteError = (e) => console.error(e);
export function setWriteErrorHandler(fn) { onWriteError = fn; }
// Called when a realtime listener fails (it is restarted automatically with backoff).
let onSyncError = (e) => console.error(e);
export function setSyncErrorHandler(fn) { onSyncError = fn; }

async function firebaseStore() {
  const { initializeApp } = await import(`${FB}/firebase-app.js`);
  const fs = await import(`${FB}/firebase-firestore.js`);
  const app = initializeApp(firebaseConfig);
  let db;
  try {
    // Multi-tab: a second open tab still gets the offline cache instead of failing over.
    db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch {
    try {
      db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
    } catch {
      db = fs.getFirestore(app);
    }
  }
  const ref = fs.doc(db, 'tournaments', TOURNAMENT_ID);
  const logCol = fs.collection(db, 'tournaments', TOURNAMENT_ID, 'logs');
  const logQuery = () => fs.query(logCol, fs.orderBy('at', 'desc'), fs.limit(300));

  // onSnapshot with an error callback; a failed listener is restarted (2 s, 4 s … max 60 s).
  function listen(target, opts, onNext, report = true) {
    let unsub = null;
    let stopped = false;
    let timer;
    let delay = 2000;
    const start = () => {
      unsub = fs.onSnapshot(target, opts, (s) => { delay = 2000; onNext(s); }, (err) => {
        if (report) onSyncError(err);
        if (stopped) return;
        timer = setTimeout(start, delay);
        delay = Math.min(delay * 2, 60000);
      });
    };
    start();
    return () => { stopped = true; clearTimeout(timer); unsub?.(); };
  }

  // Seed a brand-new tournament only when the server itself says the doc is missing.
  // Runs in the background so the first render never waits for the network.
  let seeding = false;
  const seedIfMissing = () => {
    if (seeding) return;
    seeding = true;
    fs.runTransaction(db, async (tx) => {
      const d = await tx.get(ref);
      if (!d.exists()) tx.set(ref, seedState());
    }).catch((e) => { seeding = false; console.warn('Chưa tạo được dữ liệu giải', e); });
  };

  const conv = (patch) => Object.fromEntries(
    Object.entries(patch).map(([k, v]) => [k, v === DELETE ? fs.deleteField() : v])
  );
  return {
    mode: 'firebase',
    subscribe(cb) {
      return listen(ref, {}, (s) => {
        if (s.exists()) return cb(s.data());
        // Missing only in the local cache (first open while offline): wait for the server
        // instead of showing an empty tournament as if it were real.
        if (s.metadata.fromCache) return;
        seedIfMissing();
        cb(seedState());
      });
    },
    subscribeLog(cb) {
      return listen(logQuery(), {}, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    },
    // cb(true) while some score/log change is saved on this device but not yet on the server.
    subscribePending(cb) {
      let docP = false;
      let logP = false;
      let last = null;
      const emit = () => { const p = docP || logP; if (p !== last) { last = p; cb(p); } };
      const u1 = listen(ref, { includeMetadataChanges: true }, (s) => { docP = s.metadata.hasPendingWrites; emit(); }, false);
      const u2 = listen(logQuery(), { includeMetadataChanges: true }, (s) => { logP = s.metadata.hasPendingWrites; emit(); }, false);
      return () => { u1(); u2(); };
    },
    // Firestore applies writes locally at once and syncs when online, so the
    // UI does not wait for the server (that would hang while offline).
    update(patch) { fs.updateDoc(ref, conv(patch)).catch(onWriteError); return Promise.resolve(); },
    replaceAll(next) { return fs.setDoc(ref, next); },
    log(entry) { fs.addDoc(logCol, { ...entry, at: Date.now() }).catch(onWriteError); return Promise.resolve(); },
    async clearLog() {
      const s = await fs.getDocs(logCol);
      await Promise.all(s.docs.map((d) => fs.deleteDoc(d.ref)));
    },
  };
}

// Firebase configured (real tournament): never fall back to the local demo store, because
// scores entered there would silently stay on one phone. A failure is thrown to the caller,
// which shows a blocking "Thử lại" message. Local store only in ?test or without Firebase config.
export async function createStore() {
  if (!IS_TEST && firebaseConfig && firebaseConfig.apiKey) return firebaseStore();
  return localStore();
}
