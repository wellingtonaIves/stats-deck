import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmLocalTeammate } from '../src/local-teammate.mjs';

test('adds one verified steam account on the reference team without changing the source roster', () => {
  const match = {date:'02/11/2026 17:46',map:'Mirage',matchScore:'8:13',players:['Reference','Friend','Third']};
  const params = {steamId:'76561198000000001',anchor:'Reference',player:'Guest'};
  const stats = [
    ...match.players.map(name=>({name,initial_team_number:3})),
    {name:'Guest',steam64_id:params.steamId,initial_team_number:3},
  ];
  const detail = {finished_at:'2026-11-02T20:46:00Z',map_name:'de_mirage',data_source:'matchmaking',team_scores:[{score:13},{score:8}],stats};
  assert.deepEqual(confirmLocalTeammate(match,detail,params).players,['Reference','Friend','Third','Guest']);
  assert.equal(match.players.length,3);
  stats[3].name='Old Nick';
  assert.throws(()=>confirmLocalTeammate(match,detail,params),/same team/);
  assert.equal(confirmLocalTeammate(match,detail,{...params,allowAlias:true}).rows.at(-1).name,'Guest');
  stats[3].initial_team_number=2;
  assert.throws(()=>confirmLocalTeammate(match,detail,{...params,allowAlias:true}),/same team/);
});
