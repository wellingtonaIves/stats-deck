import { utilityMetrics, originalRankingMetrics, volumeRankingMetrics, rankingMetrics, sortRankedRows, minimumMatches, rankingGroupSizes, matchesByGroupSize } from './utility-ranking.mjs';
import { parseMatchLink } from './leetify.mjs';
import { isLocalMatchDate } from './match-date.mjs';
import { roundedRate } from './ranking-counts.mjs';
import { cleanDuelPairs } from './duel-leetify.mjs';

export const maxAge = 8 * 60 * 60 * 1000;
const count = (n, max = 200) => Number.isInteger(n) && n >= 0 && n <= max;
const short = (s, length) => typeof s === 'string' && s.length > 0 && s.length <= length;
const metricSets = [utilityMetrics, originalRankingMetrics, volumeRankingMetrics, rankingMetrics];

export function cleanSnapshot(input, {localDuels = false, allowDuels = localDuels} = {}) {
  if (!input || !Number.isSafeInteger(input.fetchedAt) || input.expiresAt !== input.fetchedAt + maxAge ||
      !Array.isArray(input.matches) || !count(input.matches.length) || !input.matches.length ||
      !count(input.confirmed, input.matches.length) || !input.confirmed ||
      !Array.isArray(input.boards) || !metricSets.some(metrics => metrics.length === input.boards.length)) return null;
  const matches = [];
  for (const m of input.matches) {
    if (!m || !isLocalMatchDate(m.date) || !short(m.map,40) || !/^\d{1,2}:\d{1,2}$/.test(m.matchScore) ||
        (m.id !== null && (!parseMatchLink(m.id) || parseMatchLink(m.id) !== m.id))) return null;
    if (m.groupSize !== undefined && !rankingGroupSizes.includes(m.groupSize)) return null;
    matches.push({date:m.date, map:m.map, matchScore:m.matchScore, id:m.id,
      ...(m.groupSize === undefined ? {} : {groupSize:m.groupSize})});
  }
  if (matches.filter(m => m.id).length !== input.confirmed ||
      new Set(matches.filter(m => m.id).map(m => m.id)).size !== input.confirmed) return null;
  const boards = cleanBoards(input.boards, matches.length, input.confirmed);
  if (!boards) return null;
  let bySize;
  if (input.bySize !== undefined) {
    if (!input.bySize || typeof input.bySize !== 'object' || Array.isArray(input.bySize) ||
        !matches.every(m => rankingGroupSizes.includes(m.groupSize))) return null;
    bySize = {};
    for (const size of rankingGroupSizes) {
      const subset = matchesByGroupSize(matches, size);
      const groupBoards = input.bySize[size];
      if (!subset.length) {
        if (!Array.isArray(groupBoards) || groupBoards.length) return null;
        bySize[size] = [];
        continue;
      }
      if (!Array.isArray(groupBoards) || groupBoards.length !== boards.length) return null;
      bySize[size] = cleanBoards(groupBoards, subset.length, subset.filter(m => m.id).length);
      if (!bySize[size]) return null;
    }
  }
  let duels;
  if (allowDuels && input.duels !== undefined) {
    duels = cleanDuelPairs(input.duels,matches,boards[0].rows.map(row=>row.name));
    if (!duels) return null;
  }
  return {fetchedAt:input.fetchedAt, expiresAt:input.expiresAt, confirmed:input.confirmed, matches, boards,
    ...(bySize ? {bySize} : {}), ...(duels ? {duels} : {})};
}

function cleanBoards(inputBoards, matchCount, confirmed) {
  const boards = [];
  const metrics = metricSets.find(set => set.length === inputBoards.length);
  if (!metrics) return null;
  for (const metric of metrics) {
    const {id,title,unit,minBase,sampleLabel,percent,signed,angle,lowerBetter} = metric;
    const board = inputBoards.find(b => b && b.id === id);
    if (!board || !Array.isArray(board.rows) || !count(board.rows.length,40) || !board.rows.length) return null;
    const rows = [];
    for (const r of board.rows) {
      let counts;
      if (!r || !short(r.name,80) || !count(r.expected,matchCount) || !r.expected ||
          !count(r.available,Math.min(confirmed,r.expected)) ||
          !(r.available === 0 ? r.value === null : Number.isFinite(r.value) && r.value >= (signed ? -10000 : 0) && r.value <= (angle ? 180 : 10000))) return null;
      if (minBase && (!count(r.sample,100000) || (r.available === 0 ? r.sample !== 0 : r.sample === 0) || (percent && r.value !== null && r.value > 100))) return null;
      if (id === 'multi' && (!count(r.fourK,2000) || !count(r.aces,2000) || (!r.available && (r.fourK || r.aces)))) return null;
      if (r.counts !== undefined) {
        if (!Array.isArray(r.counts) || r.counts.length !== 2 || !r.available ||
            !count(r.counts[0], 100000000) || !count(r.counts[1], 100000) || r.counts[1] === 0 ||
            (minBase && r.counts[1] !== r.sample) ||
            roundedRate(r.counts[0], r.counts[1], metric.scale || 1) !== r.value) return null;
        counts = [...r.counts];
      }
      if (id === 'multi-2plus') {
        const buckets = [r.doubleK,r.tripleK,r.fourK,r.aces];
        if (!buckets.every(n=>count(n,20000)) || (r.available ? !counts || buckets.reduce((a,b)=>a+b,0) !== counts[0] || counts[0] > counts[1] : buckets.some(Boolean))) return null;
      }
      rows.push({
        name:r.name, available:r.available, expected:r.expected, value:r.value,
        eligible:r.available >= minimumMatches && (!minBase || r.sample >= minBase),
        ...(minBase ? {sample:r.sample} : {}),
        ...(counts ? {counts} : {}),
        ...(id === 'multi' || id === 'multi-2plus' ? {fourK:r.fourK,aces:r.aces} : {}),
        ...(id === 'multi-2plus' ? {doubleK:r.doubleK,tripleK:r.tripleK} : {}),
      });
    }
    boards.push({id,title,unit,minBase,sampleLabel,percent,signed,angle,lowerBetter,rows:sortRankedRows(rows,metric)});
  }
  return boards;
}
