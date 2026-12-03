import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { loadLeetifyMatch, fetchLeetifyDetails, matchSignature, verifyMatch, parseMatchLink, matchKey } from '../src/leetify.mjs';
import { discoverPremierLinks, fetchWithRateLimit, latestPremierMatches, rankUtility, rankingMetrics, rankingGroupSizes, matchesByGroupSize } from '../src/utility-ranking.mjs';
import { cleanSnapshot, maxAge } from '../src/shared-ranking.mjs';
import { canonicalSteamMap } from '../src/steam-maps.mjs';
import { confirmLocalTeammate } from '../src/local-teammate.mjs';
import { collectDuelPairs } from '../src/duel-leetify.mjs';

async function readPublicTeammate() {
  try {
    const config = await readFile(new URL('../.env.ranking-public.local', import.meta.url), 'utf8');
    return parseEnv(config).RANKING_PUBLIC_TEAMMATE;
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

async function main() {
  const url = new URL('/ranking', process.env.RANKING_API_URL);
  const local = url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password) throw new Error('Use HTTPS para a API de ranking remota.');
  if (!local && !process.argv.includes('--confirm-public-ranking')) throw new Error('A leitura do ranking publicado é pública. Confirme com --confirm-public-ranking.');
  const token = process.env.RANKING_WRITE_TOKEN;
  if (!token || token.length < 32) throw new Error('Defina RANKING_WRITE_TOKEN no ambiente, fora do Git.');
  const allowDuels = local || process.argv.includes('--include-duels');
  if (!local && allowDuels) {
    const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(10000)});
    await response.body?.cancel();
    if (!response.ok || response.headers.get('X-Stats-Deck-Duels') !== 'aggregates-v1') {
      throw new Error('O Worker ainda não aceita agregados públicos de Duelo. Nenhuma partida foi consultada.');
    }
  }
  const data = JSON.parse(await readFile(new URL('../public/data/stats.json', import.meta.url), 'utf8'));
  if (data.demo) throw new Error('Configure o histórico real do Especial antes de atualizar.');
  const rows = [2,3,4,5].flatMap(n => data.sizes[n].matches).map(row => ({ ...row, map:canonicalSteamMap(row.map) }));
  const referenceMatches = latestPremierMatches(rows, Infinity);
  const season = process.argv.includes('--jan-nov-2026');
  const matches = season
    ? referenceMatches.filter(match => match.date.slice(6,10) === '2026' && Number(match.date.slice(3,5)) <= 11)
    : referenceMatches.slice(0,20);
  const fetchedAt = Date.now();
  const request = (endpoint, options) => fetchWithRateLimit(endpoint, options, waiting => {
    if (waiting) console.log('Pausa por limite da Leetify; a consulta retoma sozinha.');
  }, (endpoint, options) => fetch(endpoint, { ...options, signal:AbortSignal.timeout(20000) }));
  const extras = new Map();
  const localInvite = process.env.RANKING_LOCAL_TEAMMATE;
  if (localInvite && !local) throw new Error('This teammate override is local-only.');
  const invited = local ? localInvite : await readPublicTeammate();
  let searchTeammate;
  const verifiedTeammateMatches = new Set();
  if (invited) {
    const [link, steamId, anchor, player, ...rest] = invited.split('|');
    const id = parseMatchLink(link);
    if (!id || !/^\d{17}$/.test(steamId) || !anchor?.trim() || !player?.trim() || rest.length) {
      throw new Error('Invalid teammate reference.');
    }
    const detail = await fetchLeetifyDetails(id, undefined, request);
    const candidates = referenceMatches.filter(match => matchSignature(match) === matchSignature(detail,true));
    if (candidates.length !== 1) throw new Error('No unique match for the teammate reference.');
    const match = candidates[0];
    const result = confirmLocalTeammate(match,detail,{steamId,anchor,player});
    searchTeammate = {steamId,anchor,player,allowAlias:true};
    if (matches.includes(match)) {
      match.players = result.players;
      verifiedTeammateMatches.add(matchKey(match));
      extras.set(matchKey(match),{id,rows:result.rows});
    }
  }
  const rowsFor = (match,detail) => {
    const rows = verifyMatch(match,detail);
    if (!searchTeammate) return rows;
    const matchId = matchKey(match);
    if (verifiedTeammateMatches.has(matchId)) return rows;
    try {
      const found = confirmLocalTeammate(match,detail,searchTeammate);
      match.players = found.players;
      verifiedTeammateMatches.add(matchId);
      return found.rows;
    } catch { return rows; }
  };
  const {links, seedId, seedRows} = await discoverPremierLinks(matches, undefined, request, referenceMatches);
  const supplied = process.env.RANKING_EXTRA_LINKS_FILE
    ? await readFile(process.env.RANKING_EXTRA_LINKS_FILE,'utf8')
    : (process.env.RANKING_EXTRA_LINKS || '');
  if (season && supplied.trim()) {
    const entries = [...new Set(supplied.trim().split(/\s+/).map(parseMatchLink))];
    if (entries.includes(null) || entries.length > 200) throw new Error('Use apenas links ou IDs oficiais da Leetify (até 200).');
    const known = new Set([...links.filter(entry => entry.id).map(entry => entry.id), ...[...extras.values()].map(entry => entry.id)]);
    const unresolved = new Map(links.filter(entry => !entry.id).map(entry => [matchSignature(entry.match), entry.match]));
    for (const id of entries) {
      if (known.has(id)) continue;
      try {
        const detail = await fetchLeetifyDetails(id,undefined,request);
        const match = unresolved.get(matchSignature(detail,true));
        if (match) {
          const key = matchKey(match);
          const detailRows = rowsFor(match,detail);
          if (extras.has(key) && extras.get(key).id !== id) extras.set(key,{id:null,rows:[]});
          else extras.set(key,{id,rows:detailRows});
        }
      } catch (error) {
        if (error.code === 'LEETIFY_RATE_LIMIT') throw error;
      }
      await new Promise(resolve => setTimeout(resolve,1200));
    }
    console.log('Partidas adicionais confirmadas: ' + [...extras.values()].filter(x=>x.id).length);
  }
  const results = {};
  const sources = [];
  for (const {match,id:profileId} of links) {
    const supplemental = extras.get(matchKey(match));
    const id = (supplemental && supplemental.id) || profileId;
    let confirmed = false;
    if (id) {
      try {
        const rows = supplemental && supplemental.id === id ? supplemental.rows
          : searchTeammate ? rowsFor(match,await fetchLeetifyDetails(id,undefined,request))
          : id === seedId ? seedRows
          : await loadLeetifyMatch(id, match, undefined, request);
        results[matchKey(match)] = {rows};
        confirmed = true;
      } catch (error) {
        if (error.code === 'LEETIFY_RATE_LIMIT') throw error;
        console.log('Sem dados verificados:', match.date, match.map, error.message);
      }
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
    sources.push({date:match.date, map:match.map, matchScore:match.matchScore, groupSize:match.players.length, id:confirmed ? id : null});
    if (sources.length % 10 === 0 || sources.length === matches.length) console.log(sources.length + '/' + matches.length + ' verificadas');
  }
  if (searchTeammate) console.log('Partidas com jogador verificado no mesmo time: ' + verifiedTeammateMatches.size);
  const boardsFor = subset => rankingMetrics.map(metric => ({id:metric.id, rows:rankUtility(subset,results,metric)}));
  const bySize = Object.fromEntries(rankingGroupSizes.map(size => {
    const subset = matchesByGroupSize(matches,size);
    return [size,subset.length ? boardsFor(subset) : []];
  }));
  const snapshot = cleanSnapshot({
    fetchedAt, expiresAt:fetchedAt + maxAge, matches:sources,
    confirmed:Object.keys(results).length,
    boards:boardsFor(matches), bySize,
    ...(allowDuels ? {duels:collectDuelPairs(matches,results)} : {}),
  },{allowDuels});
  if (!snapshot) throw new Error('Sem ranking válido. O cache anterior não foi alterado.');
  const response = await fetch(url, {
    method:'PUT', redirect:'error', signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
    body:JSON.stringify(snapshot),
  });
  if (!response.ok) throw new Error('Falha na atualização do cache: HTTP ' + response.status);
  const result = await response.json();
  if (result.state !== 'saved' || result.confirmed !== snapshot.confirmed || result.expiresAt !== snapshot.expiresAt ||
      (!local && allowDuels && result.duelPairs !== snapshot.duels.length)) {
    throw new Error('A API não confirmou o salvamento do ranking.');
  }
  console.log(result.confirmed + '/' + matches.length + ' publicadas no cache até ' +
    new Date(result.expiresAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}) + ' (Brasília).');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
