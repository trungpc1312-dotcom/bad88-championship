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
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] ??= {};
  if (value === undefined) delete o[parts.at(-1)];
  else o[parts.at(-1)] = value;
}

function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
}

function localStore() {
  let state = JSON.parse(safeGet(LOCAL_KEY) || 'null') || seedState();
  let logs = JSON.parse(safeGet(LOCAL_LOG) || '[]');
  const subs = new Set();
  const logSubs = new Set();
  const save = () => {
    safeSet(LOCAL_KEY, JSON.stringify(state));
    safeSet(LOCAL_LOG, JSON.stringify(logs));
    subs.forEach((cb) => cb(structuredClone(state)));
    logSubs.forEach((cb) => cb([...logs]));
  };
  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_KEY || e.key === LOCAL_LOG) {
      state = JSON.parse(safeGet(LOCAL_KEY) || 'null') || seedState();
      logs = JSON.parse(safeGet(LOCAL_LOG) || '[]');
      subs.forEach((cb) => cb(structuredClone(state)));
      logSubs.forEach((cb) => cb([...logs]));
    }
  });
  return {
    mode: 'local',
    subscribe(cb) { subs.add(cb); cb(structuredClone(state)); return () => subs.delete(cb); },
    subscribeLog(cb) { logSubs.add(cb); cb([...logs]); return () => logSubs.delete(cb); },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) setPath(state, k, v === DELETE ? undefined : v);
      save();
    },
    async replaceAll(next) { state = next; save(); },
    async log(entry) { logs.unshift({ ...entry, at: Date.now() }); logs = logs.slice(0, 300); save(); },
    async clearLog() { logs = []; save(); },
  };
}

export const DELETE = Symbol('delete');

let onWriteError = (e) => console.error(e);
export function setWriteErrorHandler(fn) { onWriteError = fn; }

async function firebaseStore() {
  const { initializeApp } = await import(`${FB}/firebase-app.js`);
  const fs = await import(`${FB}/firebase-firestore.js`);
  const app = initializeApp(firebaseConfig);
  let db;
  try {
    db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
  } catch {
    db = fs.getFirestore(app);
  }
  const ref = fs.doc(db, 'tournaments', TOURNAMENT_ID);
  const logCol = fs.collection(db, 'tournaments', TOURNAMENT_ID, 'logs');

  const snap = await fs.getDoc(ref).catch(() => null);
  if (snap && !snap.exists()) await fs.setDoc(ref, seedState());

  const conv = (patch) => Object.fromEntries(
    Object.entries(patch).map(([k, v]) => [k, v === DELETE ? fs.deleteField() : v])
  );
  return {
    mode: 'firebase',
    subscribe(cb) {
      return fs.onSnapshot(ref, (s) => cb(s.exists() ? s.data() : seedState()));
    },
    subscribeLog(cb) {
      const q = fs.query(logCol, fs.orderBy('at', 'desc'), fs.limit(300));
      return fs.onSnapshot(q, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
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

export async function createStore() {
  if (!IS_TEST && firebaseConfig && firebaseConfig.apiKey) {
    try {
      return await firebaseStore();
    } catch (e) {
      console.error('Firebase lỗi, chuyển sang chế độ thử', e);
    }
  }
  return localStore();
}
