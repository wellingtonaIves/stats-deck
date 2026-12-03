import test from 'node:test';
import assert from 'node:assert/strict';
import { describeCounts, legacyCounts } from '../src/ranking-counts.mjs';

test('displays counts alongside rates, including compatible legacy samples', () => {
  assert.equal(describeCounts('trade',{available:1,sample:25,value:72}),'18 trades em 25 oportunidades');
  assert.equal(describeCounts('hs',{available:1,sample:100,value:53}),'53 headshots em 100 kills');
  assert.equal(describeCounts('smoke',{available:1,counts:[32,200]}),'32 smokes arremessadas em 200 rounds');
  assert.equal(describeCounts('blind',{available:1,counts:[1,1]}),'1 inimigo cegado em 1 flash');
  assert.equal(describeCounts('trade',{available:1,counts:[0,25]}),'0 trades em 25 oportunidades');
  assert.equal(describeCounts('trade',{available:0,counts:[0,25]}),'');
});

test('does not guess ambiguous or inconsistent counts', () => {
  assert.equal(legacyCounts('trade',{sample:10001,value:72}),null);
  assert.equal(legacyCounts('hs',{sample:25,value:70}),null);
  assert.equal(describeCounts('smoke',{available:1,sample:200,value:16}),'');
});
