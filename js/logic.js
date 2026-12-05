// Pure tournament logic: no DOM, no storage. Shared by the app and tests.

export const GROUPS = ['A', 'B', 'C', 'D'];

// Quarter-final pairings from the deck: TK1 A1-B2, TK2 C1-D2, TK3 B1-A2, TK4 D1-C2.
export const QUARTERS = [
  { id: 'QF1', label: 'Tứ kết 1', a: ['A', 1], b: ['B', 2] },
  { id: 'QF2', label: 'Tứ kết 2', a: ['C', 1], b: ['D', 2] },
  { id: 'QF3', label: 'Tứ kết 3', a: ['B', 1], b: ['A', 2] },
  { id: 'QF4', label: 'Tứ kết 4', a: ['D', 1], b: ['C', 2] },
];

export function matchKey(t1, t2) {
  return t1 < t2 ? `${t1}_${t2}` : `${t2}_${t1}`;
}

// Score stored as {s1, s2} where s1 belongs to the smaller team id in the key.
export function scoreFor(scores, a, b) {
  const sc = scores?.[matchKey(a, b)];
  if (!sc || sc.s1 == null || sc.s2 == null) return null;
  return a < b ? { a: sc.s1, b: sc.s2, at: sc.at, by: sc.by } : { a: sc.s2, b: sc.s1, at: sc.at, by: sc.by };
}

export function shortName(fullName) {
  const clean = String(fullName || '').replace(/\(.*?\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && /^thị$/i.test(parts.at(-2))) return parts.at(-1);
  return parts.slice(-2).join(' ') || clean;
}

export function teamLabel(state, teamId) {
  const t = state.teams?.[teamId];
  if (!t) return '?';
  const n = (pid) => {
    const p = state.players?.[pid];
    return p ? (p.short || shortName(p.name)) : '?';
  };
  return `${n(t.p1)} – ${n(t.p2)}`;
}

export function teamsInGroup(state, g) {
  return Object.entries(state.teams || {})
    .filter(([, t]) => t.group === g)
    .sort((x, y) => (x[1].order ?? 0) - (y[1].order ?? 0) || (x[0] < y[0] ? -1 : 1))
    .map(([id]) => id);
}

// Round-robin order (circle method) so consecutive matches rarely share a team.
export function roundRobin(teamIds) {
  const ids = [...teamIds];
  if (ids.length < 2) return [];
  if (ids.length % 2) ids.push(null);
  const n = ids.length;
  const out = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = ids[i];
      const b = ids[n - 1 - i];
      if (a && b) out.push([a, b]);
    }
    ids.splice(1, 0, ids.pop());
  }
  return out;
}

export function groupMatches(state, g) {
  return roundRobin(teamsInGroup(state, g)).map(([a, b], i) => ({
    no: i + 1,
    group: g,
    a,
    b,
    key: matchKey(a, b),
    score: scoreFor(state.scores, a, b),
  }));
}

// Ranking: win = 1 point. Ties: head-to-head among the tied teams, then point
// difference, then points scored. Manual order (state.rankOverride[g]) wins.
export function standings(state, g) {
  const ids = teamsInGroup(state, g);
  const rows = Object.fromEntries(
    ids.map((id) => [id, { id, played: 0, won: 0, lost: 0, pf: 0, pa: 0, pts: 0 }])
  );
  for (const m of groupMatches(state, g)) {
    if (!m.score) continue;
    const A = rows[m.a];
    const B = rows[m.b];
    A.played++; B.played++;
    A.pf += m.score.a; A.pa += m.score.b;
    B.pf += m.score.b; B.pa += m.score.a;
    if (m.score.a > m.score.b) { A.won++; A.pts++; B.lost++; } else { B.won++; B.pts++; A.lost++; }
  }
  const list = Object.values(rows);
  list.forEach((r) => (r.diff = r.pf - r.pa));

  const byPts = {};
  list.forEach((r) => (byPts[r.pts] ??= []).push(r));
  const sorted = [];
  Object.keys(byPts).map(Number).sort((a, b) => b - a).forEach((p) => {
    const tied = byPts[p];
    if (tied.length > 1) {
      const set = new Set(tied.map((r) => r.id));
      tied.forEach((r) => {
        r.h2h = 0;
        for (const o of set) {
          if (o === r.id) continue;
          const sc = scoreFor(state.scores, r.id, o);
          if (sc && sc.a > sc.b) r.h2h++;
        }
      });
    } else tied[0].h2h = 0;
    tied.sort((x, y) => y.h2h - x.h2h || y.diff - x.diff || y.pf - x.pf || (x.id < y.id ? -1 : 1));
    sorted.push(...tied);
  });

  const manual = state.rankOverride?.[g];
  if (Array.isArray(manual) && manual.length === sorted.length && manual.every((id) => rows[id])) {
    const order = manual.map((id) => sorted.find((r) => r.id === id));
    order.forEach((r, i) => (r.rank = i + 1));
    return { rows: order, manual: true, done: isGroupDone(state, g) };
  }
  sorted.forEach((r, i) => (r.rank = i + 1));
  return { rows: sorted, manual: false, done: isGroupDone(state, g) };
}

export function isGroupDone(state, g) {
  const ms = groupMatches(state, g);
  return ms.length > 0 && ms.every((m) => m.score);
}

export function groupProgress(state) {
  let total = 0;
  let done = 0;
  for (const g of GROUPS) {
    const ms = groupMatches(state, g);
    total += ms.length;
    done += ms.filter((m) => m.score).length;
  }
  return { total, done };
}

// Who goes to each quarter-final slot, from the current standings.
export function qualifier(state, g, place) {
  const st = standings(state, g);
  const row = st.rows[place - 1];
  return { teamId: row?.id || null, final: st.done };
}

// One set "chạm N" without deuce: the winner has exactly N points, the loser 0..N-1.
export function validateSet(a, b, target = 21) {
  if (!Number.isInteger(a) || !Number.isInteger(b)) return 'Nhập đủ điểm hai đội.';
  if (a === b) return 'Hai đội không thể bằng điểm.';
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi !== target || lo < 0) return `Đội thắng phải đúng ${target} điểm, đội thua từ 0 đến ${target - 1}.`;
  return null;
}

// Group stage and quarter-finals: 1 set to 21, no deuce.
export function validateScore(a, b) {
  return validateSet(a, b, 21);
}

// A set may be stored as {a, b} (Firestore cannot hold nested arrays) or as [a, b].
const setPair = (s) => (Array.isArray(s) ? { a: s[0], b: s[1] } : { a: s?.a, b: s?.b });

// Best of 3 sets: 2 sets when one side wins both, a 3rd set only (and always) after 1–1.
export function validateBestOf3(sets, target = 15) {
  if (!Array.isArray(sets) || sets.length < 2) return 'Nhập đủ điểm set 1 và set 2.';
  if (sets.length > 3) return 'Tối đa 3 set.';
  let wa = 0;
  let wb = 0;
  for (let i = 0; i < sets.length; i++) {
    if (i === 2 && wa !== wb) return `Đã thắng ${Math.max(wa, wb)}–${Math.min(wa, wb)} sau 2 set, không nhập set 3.`;
    const { a, b } = setPair(sets[i]);
    const err = validateSet(a, b, target);
    if (err) return `Set ${i + 1}: ${err}`;
    if (a > b) wa++; else wb++;
  }
  if (wa === wb) return 'Hòa 1–1 sau 2 set, nhập điểm set 3.';
  return null;
}

export function setsWon(sets) {
  let a = 0;
  let b = 0;
  for (const s of sets || []) {
    const p = setPair(s);
    if (p.a > p.b) a++; else if (p.b > p.a) b++;
  }
  return { a, b };
}

// "15–10 · 12–15 · 15–9" for a best-of-3 score; '' for old single-score records.
export function setsText(score, sep = ' · ') {
  if (!Array.isArray(score?.sets) || !score.sets.length) return '';
  return score.sets.map((s) => { const p = setPair(s); return `${p.a}–${p.b}`; }).join(sep);
}

// ---------- Knockout ----------
// Quarter-finals: 1 set to 21. Semi-finals and final: best of 3 sets to 15 (spec Q2/AC20).
// For best-of-3 matches ko[id].score = {a, b, sets, at, by} with a/b = sets won.
const SINGLE_21 = { bestOf: 1, target: 21 };
const BO3_15 = { bestOf: 3, target: 15 };
export const KO = [
  ...QUARTERS.map((q) => ({ ...q, round: 'QF', format: SINGLE_21 })),
  { id: 'SF1', label: 'Bán kết 1', a: ['W', 'QF1'], b: ['W', 'QF2'], round: 'SF', format: BO3_15 },
  { id: 'SF2', label: 'Bán kết 2', a: ['W', 'QF3'], b: ['W', 'QF4'], round: 'SF', format: BO3_15 },
  { id: 'F', label: 'Chung kết', a: ['W', 'SF1'], b: ['W', 'SF2'], round: 'F', format: BO3_15 },
];

export function koFormat(id) {
  const f = KO.find((m) => m.id === id)?.format || SINGLE_21;
  return { ...f };
}

export function sourceLabel(src) {
  const [k, v] = src;
  if (k === 'W') return `Thắng ${v.replace('QF', 'TK').replace('SF', 'BK')}`;
  return `${v === 1 ? 'Nhất' : 'Nhì'} ${k}`;
}

// Resolve every knockout match: teams (manual pick > automatic), score, winner.
export function resolveKO(state) {
  const out = {};
  const ko = state.ko || {};
  const pick = (src) => {
    const [k, v] = src;
    if (k === 'W') {
      const m = out[v];
      return { teamId: m?.winner || null, final: !!m?.winner };
    }
    return qualifier(state, k, v);
  };
  for (const m of KO) {
    const rec = ko[m.id] || {};
    const A = rec.a ? { teamId: rec.a, final: true, manual: true } : pick(m.a);
    const B = rec.b ? { teamId: rec.b, final: true, manual: true } : pick(m.b);
    const sc = rec.score && rec.score.a != null ? rec.score : null;
    let winner = null;
    if (sc && A.teamId && B.teamId) winner = sc.a > sc.b ? A.teamId : B.teamId;
    out[m.id] = { ...m, A, B, score: sc, winner };
  }
  return out;
}

export function champion(state) {
  const f = resolveKO(state).F;
  if (!f.winner) return null;
  return { winner: f.winner, runnerUp: f.winner === f.A.teamId ? f.B.teamId : f.A.teamId };
}
