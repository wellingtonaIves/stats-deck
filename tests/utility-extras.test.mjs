import test from 'node:test';
import assert from 'node:assert/strict';
import { volumeRankingMetrics, rankingMetrics, rankUtility, multikillTotalBoards } from '../src/utility-ranking.mjs';
import { matchKey } from '../src/leetify.mjs';
import { cleanSnapshot, maxAge } from '../src/shared-ranking.mjs';

test('extra metrics weight by flashes or rounds and distinguish zero from missing', () => {
  const matches = [1,2,3].map(day => ({date:'0'+day+'/11/2026 01:12',map:'Dust II',players:['Player']}));
  const values = [
    {rounds_count:10,flashbang_thrown:2,flashbang_hit_friend:2,flashbang_leading_to_kill:1,smoke_thrown:4,molotov_thrown:0,he_thrown:2},
    {rounds_count:20,flashbang_thrown:8,flashbang_hit_friend:0,flashbang_leading_to_kill:0,smoke_thrown:5,molotov_thrown:0,he_thrown:1},
  ];
  const results = Object.fromEntries(matches.slice(0,2).map((match, i) => [matchKey(match),{rows:[{name:'Player', ...values[i]}]}]));
  const get = id => rankUtility(matches,results,rankingMetrics.find(m => m.id === id))[0];
  for (const [id, value] of [['friendly-blind',0.2],['flash-kill',3.33],['smoke',30],['molotov',0],['he-thrown',10]]) {
    const row = get(id);
    assert.equal(row.value,value);
    assert.equal(row.available,2);
    assert.equal(row.expected,3);
    assert.equal(row.rank,null);
  }
});

test('new snapshots round-trip and reject missing or duplicate new categories', () => {
  const now = Date.now();
  const boards = volumeRankingMetrics.map(({id}) => ({id,rows:[{name:'Player',expected:1,available:1,value:0,sample:20,fourK:0,aces:0}]}));
  const snapshot = {fetchedAt:now, expiresAt:now+maxAge, confirmed:1, boards,
    matches:[{date:'07/11/2026 01:12',map:'Cache',matchScore:'10:13',groupSize:2,id:'788c18bc-d188-419c-93f2-599f28f5d632'}],
    bySize:{2:boards,3:[],4:[],5:[]},
  };
  const clean = cleanSnapshot(snapshot);
  assert.equal(clean.boards.length,12);
  assert.equal(clean.bySize[2].length,12);
  assert.deepEqual(cleanSnapshot(clean),clean);
  assert.equal(cleanSnapshot({...snapshot,boards:boards.slice(1)}),null);
  assert.equal(cleanSnapshot({...snapshot,boards:[...boards.slice(1),boards[1]]}),null);
});

test('4Ks and aces use cached exact totals, preserving eligibility and missing data', () => {
  const projected = multikillTotalBoards([{id:'multi',rows:[
    {name:'A',available:5,expected:5,eligible:true,fourK:5,aces:1},
    {name:'B',available:4,expected:5,eligible:true,fourK:3,aces:4},
    {name:'C',available:0,expected:5,eligible:false,fourK:0,aces:0},
    {name:'D',available:1,expected:5,eligible:false,fourK:7,aces:6},
  ]}]);
  assert.deepEqual(projected[0].rows.map(({name,value,rank})=>[name,value,rank]), [
    ['A',5,1],['B',3,2],['D',7,null],['C',null,null],
  ]);
  assert.equal(projected[1].rows[0].name,'B');
});

test('one set of details supplies all new rankings and survives Worker validation', () => {
  const matches = [1,2,3].map(day=>({date:'0'+day+'/11/2026 01:12',map:'Dust II',
    matchScore:'13:10', id:'00000000-0000-0000-0000-00000000000'+day,players:['A','B'],groupSize:2}));
  const results = Object.fromEntries(matches.map((match,i)=>[matchKey(match),{rows:[
    {name:'A',rounds_count:20,he_thrown:i === 0 ? 10 : 5,he_foes_damage_avg:i === 0 ? 10 : 30,
      preaim:6,ct_leetify_rating:-0.02,t_leetify_rating:0.05,total_deaths:i === 0 ? 10 : 5,
      utility_on_death_avg:i === 0 ? 100 : 500,multi2k:2,multi3k:1,multi4k:1,multi5k:0},
    {name:'B',rounds_count:20,preaim:8,ct_leetify_rating:-0.03,t_leetify_rating:0,
      he_thrown:0,utility_on_death_avg:0,total_deaths:0,multi3k:0,multi4k:0,multi5k:0},
  ]}]));
  const boards = rankingMetrics.map(metric=>({id:metric.id,rows:rankUtility(matches,results,metric)}));
  const now = Date.now();
  const input = {fetchedAt:now,expiresAt:now+maxAge,confirmed:3,matches,boards,bySize:{2:boards,3:[],4:[],5:[]}};
  const clean = cleanSnapshot(JSON.parse(JSON.stringify(input)));
  assert.ok(clean);
  assert.deepEqual(cleanSnapshot(clean),clean);
  const row = (id,name='A')=>clean.boards.find(b=>b.id===id).rows.find(r=>r.name===name);
  assert.deepEqual([row('he-efficiency').value,row('he-efficiency').sample],[20,20]);
  assert.equal(row('preaim').rank,1);
  assert.equal(row('preaim','B').rank,2);
  assert.equal(row('rating-ct').value,-2);
  assert.equal(row('rating-ct').rank,1);
  assert.equal(row('rating-tr','B').value,0);
  assert.equal(row('utility-on-death').value,300);
  assert.equal(row('utility-on-death','B').value,null);
  assert.deepEqual(row('multi-2plus').counts,[12,60]);
  assert.equal(row('multi-2plus').doubleK,6);
  assert.equal(row('multi-2plus','B').value,null);
  boards.find(b=>b.id==='multi-2plus').rows[0].doubleK++;
  assert.equal(cleanSnapshot(input),null);
});
