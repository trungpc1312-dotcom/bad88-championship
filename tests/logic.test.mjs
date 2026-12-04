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
