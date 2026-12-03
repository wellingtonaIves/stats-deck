
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSteamDuels,steamDuel} from '../src/duel.mjs';
import {collectDuelPairs,cleanDuelPairs,leetifyDuel} from '../src/duel-leetify.mjs';
import {matchKey} from '../src/leetify.mjs';
import {rankingMetrics,rankUtility} from '../src/utility-ranking.mjs';
import {cleanSnapshot,maxAge} from '../src/shared-ranking.mjs';

const makeSteam=(day,rows)=>rows.map(([player,kills,deaths,assists])=>({date:'0'+day+'/11/2026 01:12',
  map:'Dust II',matchScore:'13:10',validPlayersCount:rows.length,player,kills,deaths,assists}));
test('Steam duel includes only shared games, exact group sizes and paired valid stats',()=>{
  const matches=buildSteamDuels([
    ...makeSteam(1,[['A',20,10,4],['B',12,8,6]]),
    ...makeSteam(2,[['A',30,10,9],['C',5,12,2]]),
    ...makeSteam(3,[['A',10,0,1],['B',18,2,undefined],['C',9,3,4]]),
    ...makeSteam(4,[['A',9,5,2],['a',10,6,2]]),
  ]);
  const full=steamDuel(matches,'A','b',0);
  assert.equal(matches.length,3);
  assert.equal(full.matches.length,2);
  assert.deepEqual(full.metrics.find(m=>m.id==='kills').values,[30,30]);
  assert.deepEqual(full.metrics.find(m=>m.id==='kda').values,[2.4,2.25]);
  assert.equal(full.metrics.find(m=>m.id==='kda').matches,1);
  assert.deepEqual(steamDuel(matches,'A','B',3).metrics.find(m=>m.id==='kd').values,[null,9]);
  assert.equal(steamDuel(matches,'A','A',0).matches.length,0);
  assert.equal(steamDuel(matches,'B','C',2).matches.length,0);
});

test('detail duels use the same per-metric sample, preserve exact totals and stay local',()=>{
  const matches=[1,2,3].map((n)=>({date:'0'+n+'/11/2026 01:12',map:'Cache',matchScore:'13:10',
    id:'00000000-0000-0000-0000-00000000000'+n,players:n===2?['B','A','C']:['A','B'],groupSize:n===2?3:2}));
  const results=Object.fromEntries(matches.map((m,i)=>[matchKey(m),{rows:[
    {name:'A',rounds_count:20,total_damage:200,smoke_thrown:7,total_kills:20,total_hs_kills:10},
    {name:'B',rounds_count:20,total_damage:i===1?null:300,smoke_thrown:8,total_kills:20,total_hs_kills:8},
  ]}]));
  const duels=collectDuelPairs(matches,results);
  assert.equal(duels.length,1);
  assert.deepEqual(cleanDuelPairs(duels,matches,['A','B','C']),duels);
  const compare=leetifyDuel(duels,'B','a',0);
  assert.equal(compare.matches,3);
  const adr=compare.metrics.find(m=>m.id==='adr');
  assert.equal(adr.matches,2);
  assert.equal(adr.eligible,false);
  assert.deepEqual(adr.values,[15,10]);
  const smoke=leetifyDuel(duels,'A','B',2).metrics.find(m=>m.id==='smoke');
  assert.deepEqual(smoke.counts,[[14,40],[16,40]]);
  assert.ok(compare.metrics.find(m=>m.id==='hs').eligible);
  const boards=rankingMetrics.map(m=>({id:m.id,rows:rankUtility(matches,results,m)}));
  const now=Date.now(), raw={matches,boards,duels,confirmed:3,fetchedAt:now,expiresAt:now+maxAge};
  assert.deepEqual(cleanSnapshot(raw,{localDuels:true}).duels,duels);
  assert.equal(cleanSnapshot(raw).duels,undefined);
  duels[0].groups[2].metrics.adr[0]=3;
  assert.equal(cleanSnapshot(raw,{localDuels:true}),null);
});

test('all six requested duel metrics use only games with data for both players',()=>{
  const matches=[1,2].map(n=>({date:'0'+n+'/11/2026 01:12',map:'Cache',players:['A','B']}));
  const a={name:'A',total_kills:20,total_hs_kills:10,trade_kill_opportunities:25,trade_kills_succeed:18,
    flash_assist:3,flashbang_thrown:4,flashbang_hit_foe:8,flashbang_leading_to_kill:2,
    rounds_count:20,he_thrown:3,he_foes_damage_avg:12.5};
  const b={name:'B',total_kills:16,total_hs_kills:4,trade_kill_opportunities:30,trade_kills_succeed:15,
    flash_assist:2,flashbang_thrown:5,flashbang_hit_foe:4,flashbang_leading_to_kill:1,
    rounds_count:20,he_thrown:0};
  const results=Object.fromEntries(matches.map((m,i)=>[matchKey(m),{rows:[
    i?{...a,total_hs_kills:20,flashbang_leading_to_kill:20}:a,i?{name:'B'}:b,
  ]}]));
  const ranking=leetifyDuel(collectDuelPairs(matches,results),'A','B',0);
  assert.equal(ranking.matches,2);
  for(const [id,aValue,bValue,counts] of [
    ['trade',72,50,[[18,25],[15,30]]],['hs',50,25,[[10,20],[4,16]]],
    ['assist',15,10,[[3,20],[2,20]]],['blind',2,0.8,[[8,4],[4,5]]],
    ['flash-kill',10,5,[[2,20],[1,20]]],['he',1.88,0,[[37.5,20],[0,20]]],
  ]){
    const row=ranking.metrics.find(m=>m.id===id);
    assert.equal(row.matches,1,id);
    assert.deepEqual(row.values,[aValue,bValue],id);
    assert.deepEqual(row.counts,counts,id);
  }
});
