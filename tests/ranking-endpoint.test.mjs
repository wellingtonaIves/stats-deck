import test from 'node:test';
import assert from 'node:assert/strict';
import {rankingEndpoint,requirePagesRankingUrl} from '../src/ranking-endpoint.mjs';

test('Pages uses a public HTTPS Worker base URL and rejects missing, local and credential-bearing URLs',()=>{
  const host='wellingtonaives.github.io';
  assert.doesNotThrow(()=>requirePagesRankingUrl('https://stats-deck.example.test/'));
  assert.equal(rankingEndpoint('https://stats-deck.example.test/',host,true),'https://stats-deck.example.test/ranking');
  for (const invalid of ['', 'http://127.0.0.1:8794', 'https://localhost', 'https://admin:pw@worker.test', 'https://worker.test/ranking','https://worker.test/?token=x']) {
    assert.throws(()=>requirePagesRankingUrl(invalid),/VUE_APP_UTILITY_API_URL/);
  }
  assert.equal(rankingEndpoint('http://127.0.0.1:8794','127.0.0.1'),'http://127.0.0.1:8794/ranking');
  assert.equal(rankingEndpoint('http://127.0.0.1:8794',host),'');
});
