import assert from 'node:assert/strict';
import { standings, groupMatches, matchKey, roundRobin, validateScore, shortName } from '../js/logic.js';
const players = {}; for (const id of ['a1','a2','a3','a4','b1','b2','b3','b4']) players[id] = { name: id, list: 1 };
const teams = { t1:{p1:'a1',p2:'b1',group:'A',order:1}, t2:{p1:'a2',p2:'b2',group:'A',order:2}, t3:{p1:'a3',p2:'b3',group:'A',order:3}, t4:{p1:'a4',p2:'b4',group:'A',order:4} };
const sc = (a,b,x,y) => [matchKey(a,b), a<b?{s1:x,s2:y}:{s1:y,s2:x}];
// round robin sizes
assert.equal(roundRobin(['1','2','3','4']).length, 6);
assert.equal(roundRobin(['1','2','3','4','5']).length, 10);
// head-to-head decides a 2-way tie: t2 beats t1, both 2 wins
let scores = Object.fromEntries([sc('t1','t2',15,21), sc('t1','t3',21,5), sc('t1','t4',21,5), sc('t2','t3',10,21), sc('t2','t4',21,19), sc('t3','t4',21,19)]);
let st = standings({players,teams,scores}, 'A');
// t1:2 wins, t2:2 wins, t3:2 wins (3-way circular) -> point diff
const ids = st.rows.map(r=>r.id);
assert.equal(st.rows[3].id, 't4');
const d = Object.fromEntries(st.rows.map(r=>[r.id,r.diff]));
assert.deepEqual(ids.slice(0,3), ['t1','t2','t3'].sort((a,b)=>d[b]-d[a]));
// simple 2-way tie by h2h with t3 beating t4 losing
scores = Object.fromEntries([sc('t1','t2',15,21), sc('t1','t3',21,5), sc('t1','t4',21,5), sc('t2','t3',21,10), sc('t2','t4',5,21), sc('t3','t4',21,19)]);
st = standings({players,teams,scores}, 'A');
// t1 2w, t2 2w, t3 1w, t4 1w. t2 beat t1 -> t2 first. t3 beat t4 -> t3 third.
assert.deepEqual(st.rows.map(r=>r.id), ['t2','t1','t3','t4']);
assert.equal(st.done, true);
assert.equal(validateScore(21,21) !== null, true);
assert.equal(validateScore(20,18) !== null, true);
assert.equal(validateScore(21,19), null);
console.log('logic tests passed');

// knockout: fill all 4 groups, play everything, check propagation
import { resolveKO, champion, GROUP_SIZE } from '../js/logic.js';
{
  const players = {}; const teams = {}; let n = 0;
  for (const g of ['A','B','C','D']) for (let i = 1; i <= GROUP_SIZE[g]; i++) { n++; players['p'+n]={name:'p'+n}; players['q'+n]={name:'q'+n}; teams[`${g}${i}`]={p1:'p'+n,p2:'q'+n,group:g,order:i}; }
  const scores = {};
  // lower order always wins -> rank 1 = X1, rank 2 = X2
  for (const g of ['A','B','C','D']) { const ids = Object.keys(teams).filter(k=>teams[k].group===g); for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) { const [k,v]=[matchKey(ids[i],ids[j]), null]; scores[k] = ids[i]<ids[j]?{s1:21,s2:10}:{s1:10,s2:21}; } }
  const st = { players, teams, scores, ko: {} };
  let r = resolveKO(st);
  // B3 and D3 fully level here (2 wins, +0, 62) -> B3 (group order); BTC picks by hand.
  assert.equal(r.QF1.A.teamId, 'A1'); assert.equal(r.QF1.B.teamId, 'B3');
  // Trung 09/12: halves A–C (TK1, TK2) and B–D (TK3, TK4)
  assert.equal(r.QF2.A.teamId, 'C1'); assert.equal(r.QF2.B.teamId, 'A2');
  assert.equal(r.QF3.A.teamId, 'B1'); assert.equal(r.QF3.B.teamId, 'D2');
  assert.equal(r.QF4.A.teamId, 'D1'); assert.equal(r.QF4.B.teamId, 'B2');
  assert.equal(r.SF1.A.teamId, null);
  st.ko = { QF1:{score:{a:21,b:15}}, QF2:{score:{a:12,b:21}}, QF3:{score:{a:21,b:3}}, QF4:{score:{a:21,b:19}}, SF1:{score:{a:21,b:18}}, SF2:{score:{a:5,b:21}}, F:{score:{a:21,b:23}} };
  r = resolveKO(st);
  // A1 and A2 meet again in the semi-final (accepted by Trung)
  assert.equal(r.SF1.A.teamId, 'A1'); assert.equal(r.SF1.B.teamId, 'A2');
  assert.equal(r.SF2.A.teamId, 'B1'); assert.equal(r.SF2.B.teamId, 'D1');
  assert.equal(r.F.A.teamId, 'A1'); assert.equal(r.F.B.teamId, 'D1');
  assert.deepEqual(champion(st), { winner: 'D1', runnerUp: 'A1' });
  // manual override of a slot
  st.ko.QF1.a = 'A3';
  assert.equal(resolveKO(st).QF1.A.teamId, 'A3');
  console.log('knockout tests passed');
}

// AC2 / Q1: group + QF = 1 set to 21, no deuce (winner exactly 21, loser 0–20)
import { validateSet, validateBestOf3, setsWon, setsText, koFormat, KO } from '../js/logic.js';
{
  assert.equal(validateScore(21, 20), null, '21–20 hợp lệ');
  assert.equal(validateScore(21, 0), null, '21–0 hợp lệ');
  assert.equal(validateScore(0, 21), null, '0–21 hợp lệ');
  for (const [a, b] of [[22, 20], [25, 10], [10, 25], [21, 21], [20, 18], [30, 28], [21, -1], [NaN, 21], [21.5, 3]]) {
    assert.notEqual(validateScore(a, b), null, `${a}–${b} phải bị từ chối`);
  }
  assert.match(validateScore(22, 20), /đúng 21/);
  // set to 15
  assert.equal(validateSet(15, 14, 15), null);
  assert.equal(validateSet(3, 15, 15), null);
  assert.notEqual(validateSet(16, 14, 15), null, '16–14 phải bị từ chối');
  assert.notEqual(validateSet(15, 15, 15), null);
  assert.notEqual(validateSet(14, 10, 15), null);
  assert.notEqual(validateSet(21, 10, 15), null);
  // best of 3 (accepts {a,b} objects – Firestore has no nested arrays – and [a,b] pairs)
  const S = (...p) => p.map(([a, b]) => ({ a, b }));
  assert.equal(validateBestOf3(S([15, 10], [15, 9])), null, '2–0 hợp lệ');
  assert.equal(validateBestOf3(S([15, 10], [12, 15], [15, 9])), null, '2–1 hợp lệ');
  assert.equal(validateBestOf3([[9, 15], [15, 12], [3, 15]]), null, '1–2 dạng mảng hợp lệ');
  assert.notEqual(validateBestOf3(S([15, 10], [15, 9], [15, 3])), null, 'set 3 khi đã 2–0 phải bị từ chối');
  assert.notEqual(validateBestOf3(S([15, 10], [12, 15])), null, '1–1 thiếu set 3 phải bị từ chối');
  assert.notEqual(validateBestOf3(S([16, 14], [15, 9])), null, '16–14 phải bị từ chối');
  assert.notEqual(validateBestOf3(S([15, 10])), null, 'chỉ 1 set phải bị từ chối');
  assert.notEqual(validateBestOf3(S([15, 10], [12, 15], [15, 15])), null);
  assert.notEqual(validateBestOf3(S([15, 10], [NaN, 15])), null);
  assert.match(validateBestOf3(S([15, 10], [12, 15])), /set 3/i);
  assert.deepEqual(setsWon(S([15, 10], [12, 15], [15, 9])), { a: 2, b: 1 });
  assert.deepEqual(setsWon(S([8, 15], [12, 15])), { a: 0, b: 2 });
  assert.equal(setsText({ a: 2, b: 1, sets: S([15, 10], [12, 15], [15, 9]) }), '15–10 · 12–15 · 15–9');
  assert.equal(setsText({ a: 21, b: 18 }), '', 'dữ liệu cũ không có set');
  // formats
  assert.deepEqual(koFormat('QF1'), { bestOf: 1, target: 21 });
  assert.deepEqual(koFormat('SF2'), { bestOf: 3, target: 15 });
  assert.deepEqual(koFormat('F'), { bestOf: 3, target: 15 });
  assert.equal(KO.filter((m) => m.format.bestOf === 3).map((m) => m.id).join(), 'SF1,SF2,F');
  console.log('score rule tests passed');
}

// AC20: resolveKO / champion with best-of-3 data (a/b = sets won), mixed with old single-score data
{
  const players = {}; const teams = {}; let n = 0;
  for (const g of ['A','B','C','D']) for (let i = 1; i <= GROUP_SIZE[g]; i++) { n++; players['p'+n]={name:'p'+n}; players['q'+n]={name:'q'+n}; teams[`${g}${i}`]={p1:'p'+n,p2:'q'+n,group:g,order:i}; }
  const scores = {};
  for (const g of ['A','B','C','D']) { const ids = Object.keys(teams).filter(k=>teams[k].group===g); for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) scores[matchKey(ids[i],ids[j])] = ids[i]<ids[j]?{s1:21,s2:10}:{s1:10,s2:21}; }
  const S = (...p) => p.map(([a, b]) => ({ a, b }));
  const st = { players, teams, scores, ko: {
    QF1:{score:{a:21,b:15}}, QF2:{score:{a:12,b:21}}, QF3:{score:{a:21,b:3}}, QF4:{score:{a:21,b:19}},
    SF1:{score:{a:1,b:2,sets:S([15,10],[12,15],[9,15])}},
    SF2:{score:{a:2,b:0,sets:S([15,13],[15,11])}},
    F:{score:{a:2,b:1,sets:S([15,10],[12,15],[15,9])}},
  } };
  const r = resolveKO(st);
  assert.equal(r.SF1.winner, 'A2');
  assert.equal(r.SF2.winner, 'B1');
  assert.equal(r.F.A.teamId, 'A2'); assert.equal(r.F.B.teamId, 'B1');
  assert.deepEqual(r.F.score.sets, S([15,10],[12,15],[15,9]));
  assert.deepEqual(champion(st), { winner: 'A2', runnerUp: 'B1' });
  // old record (single score, no sets) still resolves
  st.ko.F = { score: { a: 18, b: 21 } };
  assert.deepEqual(champion(st), { winner: 'B1', runnerUp: 'A2' });
  console.log('best-of-3 knockout tests passed');
}

// ---------- Batch 2: reviewer bugs ----------
import { koPickError } from '../js/logic.js';
import { readFileSync } from 'node:fs';
const fullState = () => {
  const players = {}; const teams = {}; let n = 0;
  for (const g of ['A','B','C','D']) for (let i = 1; i <= GROUP_SIZE[g]; i++) { n++; players['p'+n]={name:'p'+n}; players['q'+n]={name:'q'+n}; teams[`${g}${i}`]={p1:'p'+n,p2:'q'+n,group:g,order:i}; }
  const scores = {};
  // lower order always wins -> rank 1 = X1, rank 2 = X2
  for (const g of ['A','B','C','D']) { const ids = Object.keys(teams).filter(k=>teams[k].group===g); for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) scores[matchKey(ids[i],ids[j])] = ids[i]<ids[j]?{s1:21,s2:10}:{s1:10,s2:21}; }
  return { players, teams, scores, ko: {} };
};

// BUG-R1: KO score belongs to the teams that played it
{
  const st = fullState();
  st.ko = { QF1: { score: { a: 21, b: 15, teamA: 'A1', teamB: 'B3' } } };
  let r = resolveKO(st);
  assert.equal(r.QF1.winner, 'A1'); assert.equal(r.QF1.stale, false);
  assert.equal(r.SF1.A.teamId, 'A1'); assert.equal(r.SF1.A.final, true);
  // group B result changes: B3 now beats B2 and B1 -> B3 is no longer 3rd
  st.scores[matchKey('B2','B3')] = { s1: 10, s2: 21 };
  st.scores[matchKey('B1','B3')] = { s1: 10, s2: 21 };
  r = resolveKO(st);
  assert.notEqual(r.QF1.B.teamId, 'B3');
  assert.equal(r.QF1.stale, true, 'điểm cũ không áp cho đội mới');
  assert.equal(r.QF1.winner, null);
  assert.deepEqual([r.QF1.score.a, r.QF1.score.b], [21, 15], 'vẫn giữ điểm để hiển thị');
  assert.equal(r.SF1.A.teamId, null, 'đội không thắng trận nào thì không đi tiếp');
  // old score without teamA/teamB: unchanged behaviour
  st.ko.QF1 = { score: { a: 21, b: 15 } };
  r = resolveKO(st);
  assert.equal(r.QF1.stale, false); assert.equal(r.QF1.winner, 'A1');
  // manual pick change after scoring also makes it stale
  st.ko.QF1 = { a: 'A1', b: 'B4', score: { a: 21, b: 15, teamA: 'A1', teamB: 'B3' } };
  assert.equal(resolveKO(st).QF1.stale, true);
  console.log('R1 stale KO tests passed');
}

// BUG-R8: a winner slot is final only when the previous match had final teams
{
  const st = fullState();
  delete st.scores[matchKey('A3','A4')]; // group A not done -> QF1 A is provisional
  st.ko = { QF1: { score: { a: 21, b: 15 } } };
  let r = resolveKO(st);
  assert.equal(r.QF1.A.final, false);
  assert.equal(r.SF1.A.teamId, 'A1');
  assert.equal(r.SF1.A.final, false, 'thắng trận có đội tạm thì vẫn là tạm');
  st.scores[matchKey('A3','A4')] = { s1: 21, s2: 10 };
  r = resolveKO(st);
  assert.equal(r.SF1.A.final, true);
  console.log('R8 final propagation tests passed');
}

// BUG-R2: picks checked against the effective team of both slots and the same round
{
  const st = fullState();
  assert.equal(koPickError(st, 'QF1', '', ''), null, 'trở về tự động luôn được');
  assert.equal(koPickError(st, 'QF1', 'A3', ''), null, 'chọn hợp lệ');
  assert.match(koPickError(st, 'QF1', 'B3', '') || '', /khác nhau/, 'chọn tay trùng đội tự động bên kia');
  assert.match(koPickError(st, 'QF1', 'B1', '') || '', /Tứ kết 3/, 'B1 đang ở TK3');
  assert.match(koPickError(st, 'QF1', '', 'C1') || '', /Tứ kết 2/, 'C1 đang ở TK2');
  // semi-finals: SF2 gets QF3/QF4 winners; picking one of them for SF1 is rejected
  st.ko = { QF1:{score:{a:21,b:15}}, QF2:{score:{a:12,b:21}}, QF3:{score:{a:21,b:3}}, QF4:{score:{a:21,b:19}} };
  assert.match(koPickError(st, 'SF1', 'B1', '') || '', /Bán kết 2/);
  assert.equal(koPickError(st, 'SF1', 'A3', ''), null);
  // champion === runner-up: final manual pick equal to the SF2 automatic winner
  st.ko.SF1 = { score: { a: 2, b: 0, sets: [{a:15,b:3},{a:15,b:4}] } };
  st.ko.SF2 = { score: { a: 2, b: 1, sets: [{a:15,b:3},{a:4,b:15},{a:15,b:9}] } };
  assert.equal(resolveKO(st).F.B.teamId, 'B1');
  assert.match(koPickError(st, 'F', 'B1', '') || '', /khác nhau/);
  assert.equal(koPickError(st, 'F', 'A3', ''), null);
  console.log('R2 pick validation tests passed');
}

// BUG-R7: 3-way circular tie separated by diff, remaining 2 equal on diff and pf -> head-to-head
{
  const players = {}; const teams = {};
  for (let i = 1; i <= 5; i++) { players['x'+i]={name:'x'+i}; players['y'+i]={name:'y'+i}; teams['D'+i]={p1:'x'+i,p2:'y'+i,group:'D',order:i}; }
  const res = (w, l, lp) => sc(w, l, 21, lp);
  const scores = Object.fromEntries([
    res('D4','D1',15), res('D1','D2',10), res('D2','D4',15), // circular among D1, D2, D4
    res('D1','D3',10), res('D2','D3',10), res('D4','D3',5),
    res('D1','D5',10), res('D2','D5',10), res('D4','D5',10), res('D3','D5',10),
  ]);
  const st = standings({ players, teams, scores }, 'D');
  const row = Object.fromEntries(st.rows.map((r) => [r.id, r]));
  assert.equal(row.D1.diff, row.D4.diff); assert.equal(row.D1.pf, row.D4.pf);
  assert.deepEqual(st.rows.map((r) => r.id), ['D4','D1','D2','D3','D5'], 'D4 thắng D1 nên xếp trên');
  // BUG-R18: manual order with duplicate ids is ignored
  const dup = standings({ players, teams, scores, rankOverride: { D: ['D1','D1','D2','D3','D5'] } }, 'D');
  assert.equal(dup.manual, false);
  const ok = standings({ players, teams, scores, rankOverride: { D: ['D5','D4','D3','D2','D1'] } }, 'D');
  assert.equal(ok.manual, true); assert.equal(ok.rows[0].id, 'D5');
  console.log('R7/R18 standings tests passed');
}

// BUG-R6: logic.js must parse on iOS < 15.4 (no Array.prototype.at, no ??=)
{
  const src = readFileSync(new URL('../js/logic.js', import.meta.url), 'utf8');
  assert.equal(/\.at\(/.test(src), false, '.at() không chạy trên iOS cũ');
  assert.equal(/\?\?=|\|\|=|&&=/.test(src), false, 'toán tử gán logic không chạy trên iOS cũ');
  assert.equal(shortName('Nguyễn Thị Lan'), 'Lan');
  assert.equal(shortName('Trần Văn Minh'), 'Văn Minh');
  console.log('R6 old iOS syntax tests passed');
}

// BUG-R6 (all files): every js/*.js and sw.js must parse and run on Safari 14 / iOS 14.
// Optional chaining ?. and ?? are fine (Safari 13.1+).
{
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(new URL('../js/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`).concat('sw.js');
  assert.ok(files.length >= 6, 'quét đủ các file js');
  const BANNED = [
    [/\.at\(/, 'Array/String.prototype.at (Safari 15.4)'],
    [/\?\?=|\|\|=|&&=/, 'toán tử gán logic ??= ||= &&= (Safari 14 lỗi cú pháp)'],
    [/\bstructuredClone\b/, 'structuredClone (Safari 15.4)'],
    [/\bObject\.hasOwn\b/, 'Object.hasOwn (Safari 15.4)'],
    [/\.findLast(Index)?\(/, 'findLast/findLastIndex (Safari 15.4)'],
    [/\.replaceAll\(/, 'String.prototype.replaceAll'],
    [/\.(toSorted|toReversed|toSpliced|with)\(/, 'mảng không đổi (Safari 16)'],
    [/\bObject\.groupBy\b|\bMap\.groupBy\b/, 'groupBy (Safari 17.4)'],
    [/\bcrypto\.randomUUID\b/, 'crypto.randomUUID (Safari 15.4)'],
    [/\bAbortSignal\.timeout\b/, 'AbortSignal.timeout (Safari 16)'],
    [/\.showModal\(|<dialog\b/, '<dialog> (Safari 15.4)'],
    [/\(\?<[=!]/, 'RegExp lookbehind (Safari 16.4)'],
    [/\bstatic\s*\{/, 'class static block (Safari 16.4)'],
    [/\.#[A-Za-z_]|^\s*#[A-Za-z_]\w*\s*[=;(]/m, 'private field #x (Safari 14.1/15)'],
    [/^(?:export\s+)?(?:(?:const|let|var)\s+[^=\n]+=\s*)?(?:for\s+)?await\b/m, 'top-level await (Safari 15)'],
    [/\bPromise\.any\b|\bWeakRef\b|\bFinalizationRegistry\b/, 'Promise.any/WeakRef (Safari 14.1)'],
  ];
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    for (const [re, what] of BANNED) assert.equal(re.test(src), false, `${f}: ${what} không chạy trên iOS cũ`);
  }
  console.log('R6 all-files old iOS scan passed');
}

// Draw 07/12/2026: groups 4/5/3/5; KO = A1, A2, B1, B2, C1, D1, D2 + best 3rd of B/D
import { bestThird, ADVANCE, THIRD_FROM, QUARTERS, sourceLabel, teamsInGroup, teamLabel } from '../js/logic.js';
import { officialDraw, seedState, testTeams, OFFICIAL_DRAW } from '../js/seed.js';
{
  assert.deepEqual(GROUP_SIZE, { A: 4, B: 5, C: 3, D: 5 });
  assert.deepEqual(ADVANCE, { A: 2, B: 2, C: 1, D: 2 });
  assert.deepEqual(THIRD_FROM, ['B', 'D']);
  // every KO slot: 7 direct places + the best 3rd, each exactly once
  const slots = QUARTERS.flatMap((q) => [q.a, q.b]).map((x) => x.join(''));
  assert.deepEqual([...slots].sort(), ['A1', 'A2', 'B1', 'B2', 'C1', 'D1', 'D2', 'T3BD']);
  // Trung 09/12: exact pairings, halves A–C (SF1) and B–D (SF2); best 3rd of B/D plays as "Nhì C".
  assert.deepEqual(QUARTERS.map((q) => [q.id, q.a.join(''), q.b.join('')]), [
    ['QF1', 'A1', 'T3BD'], ['QF2', 'C1', 'A2'], ['QF3', 'B1', 'D2'], ['QF4', 'D1', 'B2'],
  ]);
  const half = (src) => (['QF1', 'QF2'].includes(QUARTERS.find((q) => q.a === src || q.b === src).id) ? 1 : 2);
  for (const q of QUARTERS) assert.notEqual(q.a[0], q.b[0], `${q.id} cùng bảng`);
  for (const src of QUARTERS.flatMap((q) => [q.a, q.b])) {
    assert.equal(half(src), ['A', 'C', 'T3'].includes(src[0]) ? 1 : 2, `${src.join('')} sai nhánh`);
  }
  assert.deepEqual(KO.find((m) => m.id === 'SF1').a, ['W', 'QF1']); assert.deepEqual(KO.find((m) => m.id === 'SF1').b, ['W', 'QF2']);
  assert.deepEqual(KO.find((m) => m.id === 'SF2').a, ['W', 'QF3']); assert.deepEqual(KO.find((m) => m.id === 'SF2').b, ['W', 'QF4']);
  assert.equal(sourceLabel(['T3', 'BD']), 'Hạng 3 tốt nhất B/D');

  const st = fullState();
  assert.deepEqual(Object.fromEntries(['A', 'B', 'C', 'D'].map((g) => [g, Object.values(st.teams).filter((t) => t.group === g).length])), GROUP_SIZE);
  const r0 = resolveKO(st);
  const inKO = new Set(Object.values(r0).filter((m) => m.round === 'QF').flatMap((m) => [m.A.teamId, m.B.teamId]));
  assert.equal(inKO.has('C2'), false, 'Nhì C không vào');
  assert.equal(inKO.size, 8);
  // D3 better on point difference: D3 beats D4 by more
  st.scores[matchKey('D3', 'D4')] = { s1: 21, s2: 0 };
  let t = bestThird(st);
  assert.equal(t.teamId, 'D3'); assert.equal(t.final, true); assert.equal(t.tie, false);
  assert.equal(resolveKO(st).QF1.B.teamId, 'D3');
  // the 3rd place follows the group ranking (B3 beats B2 -> B2 is 3rd)
  const s2 = fullState();
  s2.scores[matchKey('B3', 'B2')] = { s1: 10, s2: 21 }; // B3 beats B2: B2 2 wins, B3 3 wins -> B3 2nd, B2 3rd
  t = bestThird(s2);
  assert.equal(standings(s2, 'B').rows[1].id, 'B3');
  assert.equal(t.rows.find((x) => x.group === 'B').id, 'B2');
  // D3 better on points scored when points and difference are equal
  const s3 = fullState();
  s3.scores[matchKey('D3', 'D4')] = { s1: 21, s2: 15 }; s3.scores[matchKey('D1', 'D3')] = { s1: 21, s2: 15 }; // D3: diff still 0, 5 more points scored
  t = bestThird(s3);
  const d3 = t.rows.find((x) => x.id === 'D3');
  const b3 = t.rows.find((x) => x.id === 'B3');
  assert.equal(d3.pts, b3.pts); assert.equal(d3.diff, b3.diff); assert.ok(d3.pf > b3.pf);
  assert.equal(t.teamId, 'D3');
  // fully level -> tie flag, B shown, not final while a group is unfinished
  t = bestThird(fullState());
  assert.equal(t.tie, true); assert.equal(t.teamId, 'B3');
  const s4 = fullState(); delete s4.scores[matchKey('D4', 'D5')];
  assert.equal(bestThird(s4).final, false);
  assert.equal(resolveKO(s4).QF1.B.final, false, 'hạng 3 tạm khi B hoặc D chưa xong');
  // manual pick for the 3rd-place slot wins
  const s5 = fullState(); s5.ko = { QF1: { b: 'D3' } };
  assert.equal(resolveKO(s5).QF1.B.teamId, 'D3');
  console.log('draw 4/5/3/5 + best third tests passed');
}

// Official draw data: 17 teams, 34 different players, names as announced
{
  const st = seedState();
  const d = officialDraw(st);
  const teams = Object.values(d.teams);
  assert.equal(teams.length, 17);
  assert.equal(new Set(teams.flatMap((x) => [x.p1, x.p2])).size, 34);
  for (const x of teams) { assert.equal(d.players[x.p1].list, 1); assert.equal(d.players[x.p2].list, 2); }
  for (const g of ['A', 'B', 'C', 'D']) assert.equal(teams.filter((x) => x.group === g).length, GROUP_SIZE[g]);
  const full = { ...st, ...d };
  const lbl = (g) => teamsInGroup(full, g).map((id) => teamLabel(full, id));
  assert.deepEqual(lbl('C'), ['Anh Bình – Hoàng Nam', 'Nguyên – Đạt', 'Hoàng Thái – Tuấn Anh Uw']);
  assert.equal(lbl('D')[0], 'Trí Lõ – Chị Hương');
  assert.equal(lbl('B')[0], 'Phong Hý – Chị Ngân');
  assert.equal(Object.keys(OFFICIAL_DRAW).join(), 'A,B,C,D');
  // keeps players that are not in the draw untouched and does not mutate the input
  assert.equal(st.players.b17.name, 'Hà Anh Tuấn');
  // random test draw follows the new sizes
  const tt = Object.values(testTeams(st));
  for (const g of ['A', 'B', 'C', 'D']) assert.equal(tt.filter((x) => x.group === g).length, GROUP_SIZE[g]);
  console.log('official draw tests passed');
}
