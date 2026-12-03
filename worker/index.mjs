import { cleanSnapshot, maxAge } from '../src/shared-ranking.mjs';

const key = 'premier-utility-pilot-v1';
const origins = new Set(['https://wellingtonaives.github.io', 'http://127.0.0.1:8083', 'http://localhost:8083']);
const encoder = new TextEncoder();
async function authorized(request, secret) {
  const token = request.headers.get('authorization');
  if (typeof secret !== 'string' || secret.length < 32 || !token || token.length > 512) return false;
  const digest = str => crypto.subtle.digest('SHA-256', encoder.encode(str)).then(b => new Uint8Array(b));
  const [actual, expected] = await Promise.all([digest(token), digest('Bearer ' + secret)]);
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= actual[i] ^ expected[i];
  return mismatch === 0;
}
async function readSmallJson(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('body required');
  const decoder = new TextDecoder();
  let size = 0, json = '';
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 256 * 1024) {
      await reader.cancel();
      throw new Error('body too large');
    }
    json += decoder.decode(value, {stream:true});
  }
  return JSON.parse(json + decoder.decode());
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', Vary:'Origin'};
    const origin = request.headers.get('origin');
    const localDuels = env.LOCAL_DUEL_PREVIEW === true && url.hostname === '127.0.0.1' &&
      (!origin || ['http://127.0.0.1:8083','http://localhost:8083'].includes(origin));
    const publicDuels = ['true', true].includes(env.PUBLIC_DUEL_AGGREGATES) &&
      url.protocol === 'https:' && !['localhost','127.0.0.1'].includes(url.hostname);
    const allowDuels = localDuels || publicDuels;
    if (publicDuels) headers['X-Stats-Deck-Duels'] = 'aggregates-v1';
    if (origins.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
    const reply = (body, status=200) => Response.json(body, {status, headers});
    if (url.pathname !== '/ranking') return reply({error:'Not found'},404);
    if (request.method === 'GET') {
      try {
        const raw = await env.RANKING.get(key, 'json');
        const data = cleanSnapshot(raw,{allowDuels});
        return reply(data && data.expiresAt > Date.now() ? data : {state:'expired'});
      } catch {
        return reply({error:'Cache indisponível'},503);
      }
    }
    if (request.method !== 'PUT') return reply({error:'Method not allowed'},405);
    // CLI only: browser access is read-only and the write token is never in the front.
    if (origin || !(await authorized(request, env.RANKING_WRITE_TOKEN))) return reply({error:'Unauthorized'},401);
    let data;
    try {
      const raw = await readSmallJson(request);
      if (raw?.duels !== undefined && !allowDuels) return reply({error:'Duel aggregates disabled'},400);
      data = cleanSnapshot(raw,{allowDuels});
    } catch {
      return reply({error:'Invalid JSON'},400);
    }
    const now = Date.now();
    if (!data || data.fetchedAt > now || data.expiresAt - now < 61000 || now - data.fetchedAt >= maxAge) {
      return reply({error:'Snapshot inválido ou expirado'},400);
    }
    try {
      await env.RANKING.put(key, JSON.stringify(data), {expiration:Math.floor(data.expiresAt / 1000)});
      return reply({state:'saved', confirmed:data.confirmed, expiresAt:data.expiresAt, ...(data.duels ? {duelPairs:data.duels.length} : {})});
    } catch {
      return reply({error:'Não foi possível atualizar o cache'},503);
    }
  },
};
