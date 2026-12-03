import test from 'node:test';
import assert from 'node:assert/strict';
import { latestPremierMatches, linkPremierMatches, rankUtility, utilityMetrics, performanceMetrics, fetchWithRateLimit } from '../src/utility-ranking.mjs';
import { matchKey, verifyMatch } from '../src/leetify.mjs';

const id = '788c18bc-d188-419c-93f2-599f28f5d632';
const local = (minute, player, extra = {}) => ({
  date: '07/11/2026 01:' + minute, map: 'Dust II', matchScore: '10:13', player, ...extra,
});
const localRows = [12,13,14,15].flatMap(minute => ['AsX','P2','P3'].map(player => local(minute,player)));

test('selects latest independent of group size, preserving unique roster members', () => {
  const latest = latestPremierMatches([local(15,'ASX'), ...localRows], 2);
  assert.deepEqual(latest.map(x => x.date.slice(-2)), ['15','14']);
  assert.deepEqual(latest[0].players, ['ASX','P2','P3']);
});

test('matches timestamp, map aliases, score and source; rejects ambiguities', () => {
  const [match] = latestPremierMatches(localRows);
  const candidate = { id, finished_at: '2026-11-07T04:15:22Z', data_source: 'matchmaking', map_name: 'de_dust2',
    team_scores: [{score:13},{score:10}], stats: [{name:'AsX'},{name:'P2'},{name:'not the group'}] };
  assert.equal(linkPremierMatches([match], [candidate])[0].id, id);
  assert.equal(linkPremierMatches([match], [{...candidate,data_source:'faceit'}])[0].id, null);
  assert.equal(linkPremierMatches([match], [{...candidate,team_scores:[{score:13},{score:8}]}])[0].id, null);
  assert.equal(linkPremierMatches([match], [candidate,{...candidate,id:'00000000-0000-0000-0000-000000000001'}])[0].id, null);
  assert.equal(verifyMatch(match, candidate).length, 2);
});

test('differentiates zeros, missing data and sample threshold; weights by rounds', () => {
  const matches = latestPremierMatches(localRows);
  const results = {};
  for (const [i,m] of matches.entries()) results[matchKey(m)] = { rows: [
    {name: 'AsX', flash_assist: i === 0 ? 5 : 0, rounds_count: i === 0 ? 10 : 30},
    {name: 'P2', flash_assist: i === 0 ? 20 : null, rounds_count: 20},
  ] };
  const [a,b,c]=rankUtility(matches, results, utilityMetrics[1]);
  assert.deepEqual([a.name,a.value,a.rank,a.available], ['AsX',5,1,4]);
  assert.deepEqual([b.name,b.value,b.rank,b.available], ['P2',100,null,1]);
  assert.deepEqual([c.name,c.value,c.rank,c.available,c.expected], ['P3',null,null,0,4]);
});

test('waits for Retry-After and resumes the same request', async () => {
  let requests = 0;
  const waits = [];
  const result = await fetchWithRateLimit('example', {}, v => waits.push(v), async () => {
    requests++;
    return new Response(null, { status: requests === 1 ? 429 : 200, headers: { 'Retry-After': '30' } });
  }, async delay => waits.push(delay));
  assert.equal(result.status, 200);
  assert.equal(requests, 2);
  assert.deepEqual(waits, [true,30000,false]);
});

test('new metrics use weighted totals, minimum samples and exact multikill buckets', () => {
  const matches = latestPremierMatches(localRows);
  const results = Object.fromEntries(matches.map((m,i) => [matchKey(m), {rows:[
    {name:'AsX',total_damage:i===0 ? 1000 : 1500,rounds_count:i===0 ? 10 : 30,
      total_kills:20,total_hs_kills:10,trade_kills_succeed:3,trade_kill_opportunities:10,
      multi3k:2,multi4k:1,multi5k:0},
    {name:'P2',total_kills:5,total_hs_kills:5,trade_kills_succeed:2,trade_kill_opportunities:2},
    {name:'P3',multi3k:0,multi4k:0,multi5k:null,rounds_count:20},
  ]}]));
  const board = id => rankUtility(matches,results,performanceMetrics.find(metric=>metric.id===id));
  assert.equal(board('adr')[0].value,55);
  for (const [id,value,base] of [['hs',50,80],['trade',30,40]]) {
    const [eligible,shortSample] = board(id);
    assert.deepEqual([eligible.name,eligible.value,eligible.sample,eligible.rank],['AsX',value,base,1]);
    assert.deepEqual([shortSample.name,shortSample.value,shortSample.rank],['P2',100,null]);
  }
  assert.deepEqual([board('multi')[0].value,board('multi')[0].fourK,board('multi')[0].aces],[12,4,0]);
  assert.equal(board('multi').find(row=>row.name==='P3').value,null);
});

test('group filter is exact and never pulls in other matches', async () => {
  const { matchesByGroupSize }=await import('../src/utility-ranking.mjs');
  const sample=[{players:['a','b','c']},{groupSize:4},{groupSize:5}];
  assert.deepEqual(matchesByGroupSize(sample,3),[sample[0]]);
  assert.deepEqual(matchesByGroupSize(sample,4),[sample[1]]);
  assert.deepEqual(matchesByGroupSize(sample,2),[]);
  assert.deepEqual(matchesByGroupSize(sample,0),sample);
});
