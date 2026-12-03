import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.mjs';
import {maxAge} from '../src/shared-ranking.mjs';

const token = 'fixture-'.repeat(8);
const fake = (now = Date.now()) => ({
  fetchedAt:now-10000, expiresAt:now-10000+maxAge, confirmed:1,
  matches:[{date:'07/11/2026 01:12',map:'Cache',matchScore:'10:13',id:'788c18bc-d188-419c-93f2-599f28f5d632'}],
  boards:['he','assist','blind'].map(id => ({
    id, rows:[{name:'Player',expected:1,available:1,value:2,steamId:'not public'}],
  })),
});
function ctx(flags = {}) {
  let value, expiry;
  const env = {...flags,RANKING_WRITE_TOKEN:token,RANKING:{
    get:async () => value,
    put:async (key, raw, options) => {value=JSON.parse(raw); expiry=options.expiration;},
  }};
  const read = origin => worker.fetch(new Request('https://app.test/ranking',{
    headers:origin ? {Origin:origin} : {},
  }),env);
  const write = (body,secret=token,origin) => worker.fetch(new Request('https://app.test/ranking',{
    method:'PUT', headers:{Authorization:'Bearer '+secret,...(origin?{Origin:origin}:{})},body:JSON.stringify(body),
  }),env);
  return {read,write,get expiry(){return expiry;},set value(x){value=x;}};
}
test('shared reading only exposes sanitized ranking and expiry uses the original fetch time', async () => {
  const c=ctx(), snapshot=fake();
  assert.deepEqual(await (await c.read()).json(), {state:'expired'});
  assert.equal((await c.write(snapshot)).status,200);
  assert.equal(c.expiry,Math.floor(snapshot.expiresAt/1000));
  const r=await c.read('https://wellingtonaives.github.io');
  assert.equal(r.headers.get('access-control-allow-origin'),'https://wellingtonaives.github.io');
  assert.equal(r.headers.get('cache-control'),'no-store');
  const data=await r.json();
  assert.equal(data.confirmed,1);
  assert.equal(data.boards[0].rows[0].steamId,undefined);
  assert.equal(data.boards[0].rows[0].rank,null);
});
test('rejects unauthorized, browser, invalid and expired writes; no expired reads', async () => {
  const c=ctx(), s=fake();
  assert.equal((await c.write(s,'wrong')).status,401);
  assert.equal((await c.write(s,token,'https://wellingtonaives.github.io')).status,401);
  assert.equal((await c.write({...s,expiresAt:s.expiresAt+1})).status,400);
  const expired=fake(Date.now()-maxAge);
  assert.equal((await c.write(expired)).status,400);
  c.value=expired;
  assert.deepEqual(await (await c.read()).json(),{state:'expired'});
  assert.equal((await c.read('https://elsewhere.test')).headers.get('access-control-allow-origin'),null);
});

test('extended ranking snapshot preserves sample thresholds and 4K/ace counts', async () => {
  const c=ctx(), s=fake();
  s.boards.push(
    {id:'adr',rows:[{name:'Player',expected:1,available:1,value:80}]},
    {id:'hs',rows:[{name:'Player',expected:1,available:1,value:60,sample:40}]},
    {id:'trade',rows:[{name:'Player',expected:1,available:1,value:35,sample:25}]},
    {id:'multi',rows:[{name:'Player',expected:1,available:1,value:8,fourK:2,aces:1}]},
  );
  assert.equal((await c.write(s)).status,200);
  const data=await (await c.read()).json();
  assert.equal(data.boards.length,7);
  assert.equal(data.boards.find(b=>b.id==='hs').rows[0].sample,40);
  assert.equal(data.boards.find(b=>b.id==='multi').rows[0].aces,1);
  s.boards.find(b=>b.id==='hs').rows[0].value=101;
  assert.equal((await c.write(s)).status,400);
});

test('exact group-size snapshots preserve separate boards and reject mismatched coverage', async () => {
  const c=ctx(), s=fake();
  s.matches[0].groupSize=3;
  s.bySize={2:[],3:structuredClone(s.boards),4:[],5:[]};
  assert.equal((await c.write(s)).status,200);
  const out=await (await c.read()).json();
  assert.equal(out.matches[0].groupSize,3);
  assert.equal(out.bySize[3][0].rows[0].available,1);
  assert.deepEqual(out.bySize[2],[]);
  const invalid=structuredClone(s);
  invalid.bySize[3][0].rows[0].expected=2;
  assert.equal((await c.write(invalid)).status,400);
});

test('accepts a historical recorte beyond the initial 20 matches', async () => {
  const c=ctx(), s=fake();
  s.matches=Array.from({length:122},(_,i)=>({
    ...s.matches[0], groupSize:5, id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),
  }));
  s.confirmed=122;
  for(const b of s.boards){ Object.assign(b.rows[0],{expected:122,available:122}); }
  s.bySize={2:[],3:[],4:[],5:structuredClone(s.boards)};
  assert.equal((await c.write(s)).status,200);
  const out=await (await c.read()).json();
  assert.equal(out.confirmed,122);
  assert.equal(out.bySize[5][0].rows[0].expected,122);
});

test('HTTPS public duel aggregates require an explicit opt-in and preserve the original expiry', async () => {
  const s = fake();
  s.matches[0].groupSize = 2;
  for (const board of s.boards) {
    board.rows.push({...board.rows[0], name:'Other'});
  }
  s.duels = [{names:['Other','Player'], groups:{2:{matches:1,metrics:{he:[1,12,20,10,20]}}}}];
  const disabled=ctx(), publicCache=ctx({PUBLIC_DUEL_AGGREGATES:true});
  assert.equal((await disabled.write(s)).status,400);
  disabled.value=s;
  assert.equal((await (await disabled.read()).json()).duels,undefined);
  assert.equal((await publicCache.read()).headers.get('x-stats-deck-duels'),'aggregates-v1');
  assert.equal((await publicCache.write(s,token,'https://wellingtonaives.github.io')).status,401);
  const saved=await publicCache.write(s);
  assert.equal(saved.status,200);
  assert.equal((await saved.json()).duelPairs,1);
  assert.equal(publicCache.expiry,Math.floor(s.expiresAt/1000));
  const out=await (await publicCache.read('https://wellingtonaives.github.io')).json();
  assert.deepEqual(out.duels,s.duels);
  assert.equal(out.boards[0].rows[0].steamId,undefined);
  const expired=fake(Date.now()-maxAge);
  publicCache.value={...s,fetchedAt:expired.fetchedAt,expiresAt:expired.expiresAt};
  assert.deepEqual(await (await publicCache.read()).json(),{state:'expired'});
});
