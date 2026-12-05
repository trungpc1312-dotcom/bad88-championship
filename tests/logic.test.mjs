import assert from 'node:assert/strict';
import { standings, groupMatches, matchKey, roundRobin, validateScore } from '../js/logic.js';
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
import { resolveKO, champion } from '../js/logic.js';
{
  const players = {}; const teams = {}; let n = 0;
  for (const g of ['A','B','C','D']) for (let i = 1; i <= (g==='D'?5:4); i++) { n++; players['p'+n]={name:'p'+n}; players['q'+n]={name:'q'+n}; teams[`${g}${i}`]={p1:'p'+n,p2:'q'+n,group:g,order:i}; }
  const scores = {};
  // lower order always wins -> rank 1 = X1, rank 2 = X2
  for (const g of ['A','B','C','D']) { const ids = Object.keys(teams).filter(k=>teams[k].group===g); for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) { const [k,v]=[matchKey(ids[i],ids[j]), null]; scores[k] = ids[i]<ids[j]?{s1:21,s2:10}:{s1:10,s2:21}; } }
  const st = { players, teams, scores, ko: {} };
  let r = resolveKO(st);
  assert.equal(r.QF1.A.teamId, 'A1'); assert.equal(r.QF1.B.teamId, 'B2');
  assert.equal(r.QF4.A.teamId, 'D1'); assert.equal(r.QF4.B.teamId, 'C2');
  assert.equal(r.SF1.A.teamId, null);
  st.ko = { QF1:{score:{a:21,b:15}}, QF2:{score:{a:12,b:21}}, QF3:{score:{a:21,b:3}}, QF4:{score:{a:21,b:19}}, SF1:{score:{a:21,b:18}}, SF2:{score:{a:5,b:21}}, F:{score:{a:21,b:23}} };
  r = resolveKO(st);
  assert.equal(r.SF1.B.teamId, 'D2');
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
  for (const g of ['A','B','C','D']) for (let i = 1; i <= (g==='D'?5:4); i++) { n++; players['p'+n]={name:'p'+n}; players['q'+n]={name:'q'+n}; teams[`${g}${i}`]={p1:'p'+n,p2:'q'+n,group:g,order:i}; }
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
  assert.equal(r.SF1.winner, 'D2');
  assert.equal(r.SF2.winner, 'B1');
  assert.equal(r.F.A.teamId, 'D2'); assert.equal(r.F.B.teamId, 'B1');
  assert.deepEqual(r.F.score.sets, S([15,10],[12,15],[15,9]));
  assert.deepEqual(champion(st), { winner: 'D2', runnerUp: 'B1' });
  // old record (single score, no sets) still resolves
  st.ko.F = { score: { a: 18, b: 21 } };
  assert.deepEqual(champion(st), { winner: 'B1', runnerUp: 'D2' });
  console.log('best-of-3 knockout tests passed');
}
