import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarizeClutches } from '../src/demo-clutches.mjs';

test('keeps historical clutches separate and exhaustively partitions by group size', () => {
  const read = name => JSON.parse(readFileSync(new URL('../public/data/' + name, import.meta.url)));
  const old = read('clutches-old.json');
  const summary = summarizeClutches(old);
  assert.equal(summary.matchCount, 128);
  assert.equal(summary.playerCount, 10);
  assert.equal(summary.attempts, 1110);
  const partitions = [2, 3, 4, 5].map(n => summarizeClutches(old, n));
  assert.equal(partitions.reduce((n, p) => n + p.matchCount, 0), summary.matchCount);
  assert.equal(partitions.reduce((n, p) => n + p.attempts, 0), summary.attempts);
  assert.equal(summarizeClutches(read('clutches.json')).matchCount, 6);
  assert.equal(summarizeClutches(read('clutches.json')).attempts, 62);
  for (const match of old.matches) {
    assert.deepEqual(Object.keys(match).sort(), ['groupSize', 'id', 'players']);
    assert.match(match.id, /^old-\d{3}$/);
    for (const line of match.players) {
      assert.deepEqual(Object.keys(line).sort(), ['losses', 'name', 'saves', 'wins']);
      assert.doesNotMatch(line.name, /^(Edson Mario NTC|YaN NTC)$/i);
    }
  }
});
