import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalSteamMap, summarizeMaps } from '../src/steam-maps.mjs';

test('normalizes names from the Steam export, without changing unrelated maps', () => {
  for (const alias of ['Dust', ' dust II ', 'DUST2', 'Dust 2']) assert.equal(canonicalSteamMap(alias), 'Dust II');
  assert.equal(canonicalSteamMap('Nuke'), 'Nuke');
  assert.equal(canonicalSteamMap(undefined), undefined);
});

test('counts all results from both Dust aliases once and leaves the input intact', () => {
  const rows = [
    {map:'Dust', matchesCount:3, victories:1, defeats:1, draws:1},
    {map:'Dust II', matchesCount:2, victories:1, defeats:1, draws:0},
    {map:'Nuke', matchesCount:4, victories:3, defeats:1, draws:0},
  ];
  assert.deepEqual(summarizeMaps(rows), [
    {map:'Dust II', matchesCount:5, victories:2, defeats:2, draws:1},
    rows[2],
  ]);
  assert.equal(rows[0].map, 'Dust');
});
