import { matchKey } from './leetify.mjs';
import { isLocalMatchDate, dateSortValue } from './match-date.mjs';
import { canonicalSteamMap } from './steam-maps.mjs';

export const duelSizes = [2,3,4,5];
export const duelNick = name => String(name || '').normalize('NFC').trim().toLowerCase();
const validCount = v => Number.isSafeInteger(v) && v >= 0;
export const steamDuelMetrics = [
  {id:'kills',title:'Kills',field:'kills'},
  {id:'killsPerMatch',title:'Kills por partida',field:'kills',ratio:true},
  {id:'deaths',title:'Mortes',field:'deaths',lowerBetter:true},
  {id:'assists',title:'Assistências',field:'assists'},
  {id:'kd',title:'K/D',field:'kills',denominator:'deaths'},
  {id:'kda',title:'KDA',field:'kills',also:'assists',denominator:'deaths'},
];
const isRosterSize = size => duelSizes.includes(size);

export function buildSteamDuels(rows) {
  const matches = new Map();
  for (const row of rows) {
    const nick = duelNick(row.player), map = canonicalSteamMap(row.map), size = row.validPlayersCount;
    if (!nick || !map || !isLocalMatchDate(row.date) || !isRosterSize(size) || !/^\d{1,2}:\d{1,2}$/.test(row.matchScore)) continue;
    const key = matchKey({...row,map});
    if (!matches.has(key)) matches.set(key,{key,map,date:row.date,size,score:row.matchScore,players:new Map(),valid:true});
    const match = matches.get(key);
    if (match.players.has(nick) || match.size !== size || match.score !== row.matchScore) match.valid = false;
    else match.players.set(nick, row);
  }
  return [...matches.values()].filter(m=>m.valid && m.players.size === m.size)
    .sort((a,b)=>dateSortValue(b.date)-dateSortValue(a.date));
}

export function steamDuel(matches, left, right, size) {
  const keys = [left,right].map(duelNick);
  if (!keys[0] || !keys[1] || keys[0] === keys[1]) return {matches:[],metrics:[]};
  const shared = matches.filter(m=>(!size || size===m.size) && keys.every(k=>m.players.has(k)));
  const metrics = steamDuelMetrics.map(metric=>{
    const fields = [metric.field,metric.also,metric.denominator].filter(Boolean);
    const paired = shared.map(m=>keys.map(k=>m.players.get(k))).filter(pair=>
      pair.every(row=>fields.every(field=>validCount(row[field]))));
    const values = keys.map((_,i)=>{
      if (!paired.length) return null;
      const stats = paired.reduce(([sum,base],p)=>[sum+p[i][metric.field]+(metric.also ? p[i][metric.also] : 0),
        base+(metric.denominator ? p[i][metric.denominator] : 1)],[0,0]);
      return metric.denominator || metric.ratio ? (stats[1] ? stats[0]/stats[1] : null) : stats[0];
    });
    return {...metric, matches:paired.length, values};
  });
  return {matches:shared,metrics};
}
