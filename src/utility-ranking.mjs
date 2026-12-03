import { dateSortValue, isLocalMatchDate } from './match-date.mjs';
import { roundedRate, supportsCounts } from './ranking-counts.mjs';
import { loadLeetifyMatch, matchKey, matchSignature, parseMatchLink, verifiedLinks } from './leetify.mjs';

const api = 'https://api-public.cs-prod.leetify.com';
export const minimumMatches = 3;
const nickname = value => value.normalize('NFC').trim().toLowerCase();
const valid = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function latestPremierMatches(rows, limit = 20) {
  const groups = new Map();
  for (const row of rows) {
    if (!isLocalMatchDate(row.date) || !row.map || !row.matchScore || !row.player) continue;
    const key = matchKey(row);
    if (!groups.has(key)) groups.set(key, { date: row.date, map: row.map, matchScore: row.matchScore, players: [] });
    const group = groups.get(key);
    if (group.matchScore !== row.matchScore) group.ambiguous = true;
    if (!group.players.some(name => nickname(name) === nickname(row.player))) group.players.push(row.player);
  }
  return [...groups.values()].filter(group => !group.ambiguous && group.players.length >= 2)
    .sort((a,b) => dateSortValue(b.date) - dateSortValue(a.date)).slice(0, limit);
}

export function linkPremierMatches(matches, history) {
  const bySignature = new Map();
  for (const row of history) {
    if (row.data_source !== 'matchmaking' || !parseMatchLink(row.id)) continue;
    const key = matchSignature(row, true);
    if (!key) continue;
    if (!bySignature.has(key)) bySignature.set(key, new Set());
    bySignature.get(key).add(row.id);
  }
  return matches.map(match => {
    const ids = bySignature.get(matchSignature(match));
    return { match, id: ids && ids.size === 1 ? [...ids][0] : null };
  });
}

export async function discoverPremierLinks(matches, signal, fetcher = fetch, referenceMatches = matches) {
  const seed = referenceMatches.find(match => verifiedLinks[matchKey(match)]);
  if (!seed) throw new Error('A partida de referência não está neste recorte.');
  const seedId = verifiedLinks[matchKey(seed)];
  const seedRows = await loadLeetifyMatch(seedId, seed, signal, fetcher);
  // Reference profile used to locate shared match IDs; the full match report supplies the group metrics.
  const reference = seedRows.find(row => nickname(row.name) === '- asx');
  if (!reference || !/^\d{17}$/.test(reference.steam64_id)) throw new Error('O perfil de referência não está disponível.');
  const response = await fetcher(api + '/v3/profile/matches?steam64_id=' + reference.steam64_id, {
    signal, cache: 'no-store', credentials: 'omit',
  });
  if (response.status === 429) throw new Error('A Leetify limitou as consultas. Tente de novo em instantes.');
  if (!response.ok) throw new Error('O histórico público da Leetify não está disponível.');
  const history = await response.json();
  if (!Array.isArray(history)) throw new Error('Formato inesperado no histórico da Leetify.');
  return { links: linkPremierMatches(matches, history).map(entry => matchKey(entry.match) === matchKey(seed) ? { match: entry.match, id: seedId } : entry), seedId, seedRows };
}

export const utilityMetrics = [
  { id: 'he', title: 'Dano de HE em inimigos', unit: 'dano/round', parts: p =>
    valid(p.he_thrown) && (p.he_thrown === 0 || valid(p.he_foes_damage_avg)) && valid(p.rounds_count)
      ? [p.he_thrown === 0 ? 0 : p.he_foes_damage_avg * p.he_thrown, p.rounds_count] : null },
  { id: 'assist', title: 'Assistências por flash', unit: 'assist./100 rounds', scale: 100, parts: p =>
    valid(p.flash_assist) && valid(p.rounds_count) ? [p.flash_assist, p.rounds_count] : null },
  { id: 'blind', title: 'Inimigos cegados por flash', unit: 'inimigos/flash', parts: p =>
    valid(p.flashbang_hit_foe) && valid(p.flashbang_thrown) ? [p.flashbang_hit_foe, p.flashbang_thrown] : null },
];

export const performanceMetrics = [
  { id:'adr', title:'Carregador', unit:'dano/round (ADR)', parts:p =>
    valid(p.total_damage) && valid(p.rounds_count) ? [p.total_damage, p.rounds_count] : null },
  { id:'hs', title:'Só Capa', unit:'% de kills com headshot', percent:true, minBase:30, sampleLabel:'kills',
    parts:p => valid(p.total_hs_kills) && valid(p.total_kills) && p.total_hs_kills <= p.total_kills
      ? [p.total_hs_kills, p.total_kills] : null, scale:100 },
  { id:'trade', title:'Parceiro de Trade', unit:'% de oportunidades convertidas', percent:true, minBase:20, sampleLabel:'oportunidades',
    parts:p => valid(p.trade_kills_succeed) && valid(p.trade_kill_opportunities) && p.trade_kills_succeed <= p.trade_kill_opportunities
      ? [p.trade_kills_succeed, p.trade_kill_opportunities] : null, scale:100 },
  { id:'multi', title:'Abre-Latas', unit:'rounds de 3+ kills / 100 rounds', scale:100,
    parts:p => [p.multi3k,p.multi4k,p.multi5k,p.rounds_count].every(valid) &&
      p.multi3k+p.multi4k+p.multi5k <= p.rounds_count
      ? [p.multi3k+p.multi4k+p.multi5k,p.rounds_count] : null },
];
export const originalRankingMetrics = [...utilityMetrics, ...performanceMetrics];
export const newUtilityMetrics = [
  { id:'friendly-blind', title:'Fogo Amigo', unit:'aliados cegados por flash', parts:p =>
    valid(p.flashbang_hit_friend) && valid(p.flashbang_thrown) ? [p.flashbang_hit_friend, p.flashbang_thrown] : null },
  { id:'flash-kill', title:'Flashes que geraram kill', unit:'flashes que geraram kill / 100 rounds', scale:100, parts:p =>
    valid(p.flashbang_leading_to_kill) && valid(p.rounds_count) ? [p.flashbang_leading_to_kill, p.rounds_count] : null },
];
export const usageMetrics = [
  ['smoke', 'Smokes arremessadas', 'smoke_thrown'],
  ['molotov', 'Molotovs arremessadas', 'molotov_thrown'],
  ['he-thrown', 'HEs arremessadas', 'he_thrown'],
].map(([id,title,field]) => ({
  id,title,unit:'arremessos / 100 rounds',scale:100,
  parts:p => valid(p[field]) && valid(p.rounds_count) ? [p[field], p.rounds_count] : null,
}));
export const volumeRankingMetrics = [...originalRankingMetrics, ...newUtilityMetrics, ...usageMetrics];
const perMatch = value => Number.isFinite(value) ? [value,1] : null;
const multiBuckets = p => [p.multi2k,p.multi3k,p.multi4k,p.multi5k];
export const detailPerformanceMetrics = [
  {id:'multi-2plus',title:'Colecionador de Multikills',unit:'rounds de 2+ kills / 100 rounds',scale:100,parts:p => {
    const buckets = multiBuckets(p);
    const total = buckets.every(Number.isSafeInteger) && buckets.every(valid) ? buckets.reduce((a,b)=>a+b,0) : null;
    return total !== null && Number.isSafeInteger(p.rounds_count) && total <= p.rounds_count ? [total,p.rounds_count] : null;
  }},
  {id:'preaim',title:'Mira no Lugar',unit:'ângulo médio por partida (menor é melhor)',lowerBetter:true,angle:true,
    parts:p => valid(p.preaim) && p.preaim <= 180 ? perMatch(p.preaim) : null},
  ...[['ct','CT','ct_leetify_rating'],['tr','TR','t_leetify_rating']].map(([id,side,field]) => ({
    id:'rating-'+id,title:'Rei do '+side,unit:'Leetify Rating médio por partida',signed:true,scale:100,parts:p => perMatch(p[field]),
  })),
];
export const detailUtilityMetrics = [
  {id:'he-efficiency',title:'Granadeiro',unit:'dano médio em inimigos / HE',minBase:20,sampleLabel:'HEs',
    parts:p => valid(p.he_foes_damage_avg) && Number.isSafeInteger(p.he_thrown) && p.he_thrown > 0
      ? [p.he_foes_damage_avg*p.he_thrown,p.he_thrown] : null},
  {id:'utility-on-death',title:'Mão de Vaca',unit:'valor médio de utilitários guardados por morte',
    parts:p => valid(p.utility_on_death_avg) && Number.isSafeInteger(p.total_deaths) && p.total_deaths > 0
      ? [p.utility_on_death_avg*p.total_deaths,p.total_deaths] : null},
];
export const rankingMetrics = [...volumeRankingMetrics, ...detailPerformanceMetrics, ...detailUtilityMetrics];

export function sortRankedRows(rows, {lowerBetter = false} = {}) {
  const sorted = [...rows].sort((a,b) => Number(b.eligible)-Number(a.eligible) ||
    Number(a.value === null)-Number(b.value === null) ||
    (lowerBetter ? a.value-b.value : b.value-a.value) || b.available-a.available || a.name.localeCompare(b.name,'pt-BR'));
  return sorted.map(row => ({...row,rank:row.eligible ? sorted.findIndex(x=>x.eligible && x.value===row.value)+1 : null}));
}

// Read-only projections: old and new caches already contain these exact totals.
export function multikillTotalBoards(boards) {
  const source = boards.find(board=>board.id==='multi');
  if (!source) return [];
  return [['four-k','4Ks','rounds com exatamente 4 kills','fourK'],['aces','Aces','rounds com exatamente 5 kills','aces']].map(
    ([id,title,unit,field]) => ({id,title,unit,rows:sortRankedRows(source.rows.map(row=>({
      name:row.name,available:row.available,expected:row.expected,eligible:row.eligible,
      value:row.available ? row[field] : null,
    })))}));
}

export const rankingGroupSizes = Object.freeze([2,3,4,5]);
export function rankingGroupSize(match) {
  return Array.isArray(match.players) ? match.players.length : match.groupSize;
}
export function matchesByGroupSize(matches, size) {
  return rankingGroupSizes.includes(size) ? matches.filter(match => rankingGroupSize(match) === size) : matches;
}

export function rankUtility(matches, results, metric) {
  const players = new Map();
  for (const match of matches) {
    const result = results[matchKey(match)];
    const byNick = new Map(((result && result.rows) || []).map(row => [nickname(row.name), row]));
    for (const name of match.players) {
      const nick = nickname(name);
      if (!players.has(nick)) players.set(nick, { name, expected: 0, available: 0, total: 0, base: 0, fourK: 0, aces: 0, doubleK: 0, tripleK: 0 });
      const player = players.get(nick);
      player.expected++;
      const row = byNick.get(nick);
      const parts = row && metric.parts(row);
      if (parts && parts[1] > 0) {
        player.available++;
        player.total += parts[0];
        player.base += parts[1];
        if (metric.id === 'multi' || metric.id === 'multi-2plus') {
          player.fourK += row.multi4k;
          player.aces += row.multi5k;
          if (metric.id === 'multi-2plus') {
            player.doubleK += row.multi2k;
            player.tripleK += row.multi3k;
          }
        }
      }
    }
  }
  const values = [...players.values()].map(player => ({
    ...player, value: player.base ? roundedRate(player.total, player.base, metric.scale || 1) : null,
    sample: player.base,
    ...(supportsCounts(metric.id) && player.base > 0 && Number.isSafeInteger(player.total) && Number.isSafeInteger(player.base)
      ? {counts:[player.total,player.base]} : {}),
    eligible: player.available >= minimumMatches && player.base >= (metric.minBase || 0),
  }));
  return sortRankedRows(values, metric);
}

export async function fetchWithRateLimit(url, options, onWait, fetcher = fetch, pause = waitForRetry) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetcher(url, options);
    if (response.status !== 429 || attempt >= 3) return response;
    const header = response.headers.get('Retry-After');
    const seconds = /^\d+$/.test(header || '') ? Number(header) :
      header ? (Date.parse(header) - Date.now()) / 1000 : NaN;
    const delay = Math.max(1000, Number.isFinite(seconds) ? seconds * 1000 : 61000);
    if (delay > 180000) return response;
    onWait(true);
    try {
      await pause(delay, options.signal);
    } finally {
      onWait(false);
    }
  }
}

function waitForRetry(delay, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(signal.reason);
    const cleanup = () => signal && signal.removeEventListener('abort', onAbort);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(signal.reason);
    };
    const timer = setTimeout(() => { cleanup(); resolve(); }, delay);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}
