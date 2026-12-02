import { dateSortValue, isLocalMatchDate } from '../src/match-date.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMetric, loadLeetifyMatch, parseMatchLink, verifyMatch } from '../src/leetify.mjs';
const id='01234567-1234-1234-1234-123456789abc';
const match={date:'07/11/2026 01:12',map:'Cache',matchScore:'10:13',players:['Demo A','Demo B']};
const fixture={id,data_source:'matchmaking',finished_at:'2026-11-07T04:12:02Z',map_name:'de_cache',
 team_scores:[{score:13},{score:10}],stats:[{name:'demo a',dpr:55},{name:'Demo B',dpr:70},{name:'Other',dpr:100}]};
test('reads only supported ID or Leetify link',()=>{
 assert.equal(parseMatchLink(id),id);assert.equal(parseMatchLink('https://leetify.com/app/match-details/'+id+'/details-general'),id);
 assert.equal(parseMatchLink('https://example.com/app/match-details/'+id),null);
});
test('filters out other players and validates date, map, score and source',()=>{
 assert.equal(verifyMatch(match,fixture).length,2);
 for (const change of [{data_source:'faceit'},{map_name:'de_mirage'},{finished_at:'2026-11-07T03:12:02Z'},{team_scores:[{score:13},{score:11}]}])
   assert.throws(()=>verifyMatch(match,{...fixture,...change}),/não corresponde/);
 assert.throws(()=>verifyMatch(match,{...fixture,stats:[...fixture.stats,{name:'Demo A'}]}),/confirmar/);
});
test('preserves zero, missing values and converts units',()=>{
 assert.equal(formatMetric(0,'percentage'),'0%');assert.equal(formatMetric(null),'—');
 assert.equal(formatMetric(.5781,'time'),'578 ms');assert.equal(formatMetric(.1335,'percentage'),'13,35%');
});
test('requests on demand without browser cache or credentials',async()=>{
 const rows=await loadLeetifyMatch(id,match,null,async(url,opts)=>{
  assert.ok(url.startsWith('https://api-public.cs-prod.leetify.com/v2/matches/'));
  assert.equal(opts.cache,'no-store'); assert.equal(opts.credentials,'omit');
  return {ok:true,json:async()=>fixture};
 });
 assert.equal(rows.length,2);
 await assert.rejects(loadLeetifyMatch(id,match,null,async()=>({ok:false,status:429})),/Limite/);
});

test('reads and sorts the exported Brazilian dates as day/month',()=>{
 assert.ok(isLocalMatchDate('07/11/2026 01:12'));
 assert.equal(new Date(dateSortValue('07/11/2026 01:12')).toISOString(),'2026-11-07T01:12:00.000Z');
 assert.ok(dateSortValue('13/10/2026 21:00') < dateSortValue('07/11/2026 01:12'));
});
test('uses the match page display units for Leetify rating and ADR',()=>{
 assert.equal(formatMetric(-.0288,'rating'),'-2,88');
 assert.equal(formatMetric(.0441,'rating'),'+4,41');
 assert.equal(formatMetric(69.17,'integer'),'69');
});