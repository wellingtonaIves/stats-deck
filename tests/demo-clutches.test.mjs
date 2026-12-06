import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeClutches } from '../src/demo-clutches.mjs';
const player=(name,wins,losses,saves)=>({name,wins,losses,saves});
const duel={date:'01/01/2026 00:00',map:'Nuke',score:'13:7',groupSize:2,players:[player('A',1,2,1),player('B',0,0,0)]};
const trio={date:'01/01/2026 01:00',map:'Cache',score:'13:8',groupSize:3,players:[player('A',1,0,0),player('B',2,0,0),player('C',0,0,2)]};
test('counts events and opportunities, ignores zero scores, ties share rank',()=>{
  const all=summarizeClutches({matches:[duel,trio]});
  assert.deepEqual(all.totals,{wins:4,losses:2,saves:3});
  assert.equal(all.attempts,9);
  assert.deepEqual(all.boards.wins.map(p=>[p.name,p.place,p.attempts,p.matches]),[['A',1,5,2],['B',1,2,2]]);
  assert.deepEqual(all.boards.losses.map(p=>p.name),['A']);
});
test('uses exact group selection and shows empty coverage for missing demos',()=>{
  assert.equal(summarizeClutches({matches:[duel,trio]},2).attempts,4);
  assert.equal(summarizeClutches({matches:[duel,trio]},4).matchCount,0);
});
test('rejects duplicate games even outside filter and negative counts',()=>{
  assert.throws(()=>summarizeClutches({matches:[trio,trio]},2),/Duplicate replay/);
  assert.throws(()=>summarizeClutches({matches:[{...duel,players:[player('A',-1,0,0),player('B',0,0,0)]}]}));
});