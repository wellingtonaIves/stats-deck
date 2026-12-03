import { rankingMetrics, minimumMatches } from './utility-ranking.mjs';
import { duelNick, duelSizes } from './duel.mjs';
import { matchKey } from './leetify.mjs';
import { roundedRate, supportsCounts } from './ranking-counts.mjs';

export const featuredDuelIds = ['trade','hs','assist','blind','flash-kill','he'];
const ids = [...featuredDuelIds,'adr','multi','friendly-blind','smoke','molotov','he-thrown','he-efficiency','preaim','rating-ct','rating-tr'];
export const duelLeetifyMetrics = ids.map(id=>rankingMetrics.find(m=>m.id===id));
const weightOK = value => Number.isFinite(value) && value > 0 && value <= 1e5;
const sumOK = (value,metric) => Number.isFinite(value) && value >= (metric.signed ? -1e8 : 0) && value <= 1e8;
const tallyOK = (n,max) => Number.isInteger(n) && n > 0 && n <= max;
const pairKey = (a,b) => JSON.stringify([a,b].sort());

export function collectDuelPairs(matches, results) {
  const pairs = new Map();
  for (const match of matches) {
    const result = results[matchKey(match)];
    const rows = result && result.rows;
    if (!rows) continue;
    const byNick = new Map(rows.map(row=>[duelNick(row.name), row]));
    const names = [...new Map(match.players.map(name=>[duelNick(name), name])).entries()]
      .filter(([nick])=>byNick.has(nick)).sort(([a],[b])=>a<b?-1:a>b?1:0);
    for (let i=0;i<names.length;i++) for (let j=i+1;j<names.length;j++) {
      const [a,b] = [names[i],names[j]], key = pairKey(a[0],b[0]);
      if (!pairs.has(key)) pairs.set(key,{names:[a[1],b[1]],groups:{}});
      const pair = pairs.get(key), size = match.players.length;
      const group = pair.groups[size] || (pair.groups[size]={matches:0,metrics:{}});
      group.matches++;
      for (const metric of duelLeetifyMetrics) {
        const p = metric.parts(byNick.get(a[0])), q = metric.parts(byNick.get(b[0]));
        if (!p || !q || !weightOK(p[1]) || !weightOK(q[1]) || !sumOK(p[0],metric) || !sumOK(q[0],metric)) continue;
        const [n,lt,lb,rt,rb] = group.metrics[metric.id] || [0,0,0,0,0];
        group.metrics[metric.id] = [n+1,lt+p[0],lb+p[1],rt+q[0],rb+q[1]];
      }
    }
  }
  return [...pairs.values()];
}

export function cleanDuelPairs(raw,matches,knownNames) {
  if (!Array.isArray(raw) || raw.length > 780) return null; // At most 40 distinct ranking players.
  const seen = new Set(), pairs = [], allowedNames = new Set(knownNames.map(duelNick));
  const verified = Object.fromEntries(duelSizes.map(n=>[n,matches.filter(m=>m.id && m.groupSize===n).length]));
  for (const pair of raw) {
    if (!pair || !Array.isArray(pair.names) || pair.names.length !== 2 ||
      !pair.names.every(n=>typeof n==='string' && n.length<=80 && allowedNames.has(duelNick(n)))) return null;
    const [a,b] = pair.names.map(duelNick), key = pairKey(a,b);
    if (!a || a >= b || seen.has(key) || !pair.groups || typeof pair.groups!=='object' || Array.isArray(pair.groups)) return null;
    seen.add(key);
    const groups = {};
    const sizes = Object.keys(pair.groups);
    if (!sizes.length || sizes.some(n=>!duelSizes.map(String).includes(n))) return null;
    for (const size of sizes) {
      const group = pair.groups[size], metrics = {};
      if (!group || !tallyOK(group.matches,verified[size]) || !group.metrics || typeof group.metrics !== 'object' ||
        Array.isArray(group.metrics) || Object.keys(group.metrics).some(id=>!ids.includes(id))) return null;
      for (const metric of duelLeetifyMetrics) {
        const tuple = group.metrics[metric.id];
        if (tuple === undefined) continue;
        if (!Array.isArray(tuple) || tuple.length !== 5) return null;
        const [n,lt,lb,rt,rb] = tuple;
        if (!tallyOK(n,group.matches) || !sumOK(lt,metric) || !sumOK(rt,metric) || !weightOK(lb) || !weightOK(rb) ||
            (metric.percent && (lt > lb || rt > rb))) return null;
        metrics[metric.id] = [...tuple];
      }
      groups[size] = {matches:group.matches,metrics};
    }
    pairs.push({names:[...pair.names],groups});
  }
  return pairs;
}

export function leetifyDuel(pairs,left,right,size) {
  const [a,b] = [left,right].map(duelNick);
  if (!a || !b || a===b) return {matches:0,metrics:[]};
  const pair = pairs.find(p=>pairKey(...p.names.map(duelNick))===pairKey(a,b));
  if (!pair) return {matches:0,metrics:[]};
  const groups = size ? [pair.groups[size]].filter(Boolean) : Object.values(pair.groups);
  const metrics = duelLeetifyMetrics.map(metric=>{
    const [n,lt,lb,rt,rb] = groups.reduce((totals,g)=>totals.map((v,i)=>v+(g.metrics[metric.id] ? g.metrics[metric.id][i] : 0)),[0,0,0,0,0]);
    const parts = a<b ? [[lt,lb],[rt,rb]] : [[rt,rb],[lt,lb]];
    return {...metric,matches:n,
      values:parts.map(([total,base])=>n ? roundedRate(total,base,metric.scale||1) : null),
      eligible:n>=minimumMatches && (!metric.minBase || parts.every(([,base])=>base>=metric.minBase)),
      counts:parts.map(values=>n && (metric.id==='he' || (supportsCounts(metric.id) && values.every(Number.isSafeInteger))) ? values : null)};
  });
  return {matches:groups.reduce((n,g)=>n+g.matches,0),metrics};
}
