const matchUrl = 'https://leetify.com/app/match-details/';
const apiUrl = 'https://api-public.cs-prod.leetify.com/v2/matches/';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const verifiedLinks = Object.freeze({
  '07/11/2026 01:12|cache': '788c18bc-d188-419c-93f2-599f28f5d632',
});
export const normalizeMap = map => String(map || '').trim().toLowerCase().replace(/^de_/, '').replace(/^dust ii$/, 'dust2');
const normalizeName = name => String(name || '').normalize('NFC').trim().toLowerCase();
export const matchKey = match => match.date + '|' + normalizeMap(match.map);
export const sourceLink = id => matchUrl + id + '/details-general';

export function parseMatchLink(value) {
  const input = String(value || '').trim();
  if (uuid.test(input)) return input.toLowerCase();
  try {
    const u = new URL(input);
    const m = u.pathname.match(/^\/app\/match-details\/([^/]+)(?:\/[\w-]+)?\/?$/);
    if (u.origin === 'https://leetify.com' && !u.username && !u.password && m && uuid.test(m[1])) {
      return m[1].toLowerCase();
    }
  } catch { /* invalid URL */ }
  return null;
}

function localMinute(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).reduce((o,p) => { o[p.type] = p.value; return o; }, {});
  return parts.day + '/' + parts.month + '/' + parts.year + ' ' + parts.hour + ':' + parts.minute;
}

function sortedScore(values) {
  if (values.length !== 2 || values.some(v => !/^\d+$/.test(String(v).trim()))) return null;
  return values.map(Number).sort((a,b)=>a-b).join(':');
}

export function matchSignature(row, fromLeetify = false) {
  const date = fromLeetify ? localMinute(row.finished_at) : row.date;
  const map = normalizeMap(fromLeetify ? row.map_name : row.map);
  const scores = fromLeetify
    ? (Array.isArray(row.team_scores) ? row.team_scores.map(team => team.score) : [])
    : String(row.matchScore || '').split(':');
  const score = sortedScore(scores);
  return date && map && score ? [date, map, score].join('|') : null;
}

export function verifyMatch(expected, match) {
  const expectedScore = sortedScore(String(expected.matchScore || '').split(':'));
  const receivedScore = sortedScore(Array.isArray(match.team_scores) ? match.team_scores.map(team => team.score) : []);
  if (match.data_source !== 'matchmaking' || !expectedScore || expectedScore !== receivedScore ||
      normalizeMap(match.map_name) !== normalizeMap(expected.map) ||
      localMinute(match.finished_at) !== expected.date || !Array.isArray(match.stats)) {
    throw new Error('Esse link não corresponde ao mapa, horário e placar da partida selecionada.');
  }
  const roster = new Set(expected.players.map(normalizeName));
  const found = new Map();
  const ambiguous = new Set();
  for (const row of match.stats) {
    const nick = normalizeName(row.name);
    if (!roster.has(nick)) continue;
    if (found.has(nick)) ambiguous.add(nick);
    found.set(nick, row);
  }
  const group = [...found.entries()].filter(([nick]) => !ambiguous.has(nick)).map(([, row]) => row);
  if (group.length < 2) throw new Error('Não consegui confirmar os jogadores do grupo nessa partida.');
  return group;
}

export async function fetchLeetifyDetails(id, signal, fetcher = fetch) {
  if (!uuid.test(id)) throw new Error('Link ou ID do Leetify inválido.');
  const r = await fetcher(apiUrl + id, { signal, cache: 'no-store', credentials: 'omit' });
  if (r.status === 429) {
    const error = new Error('Limite de consultas do Leetify. Tente novamente daqui a pouco.');
    error.code = 'LEETIFY_RATE_LIMIT';
    throw error;
  }
  if (r.status === 401 || r.status === 403 || r.status === 404)
    throw new Error('Essa partida não está disponível pela API pública do Leetify.');
  if (!r.ok) throw new Error('Leetify indisponível no momento. Tente novamente.');
  const details = await r.json();
  if (details.id !== id) throw new Error('O Leetify retornou uma partida diferente.');
  return details;
}

export async function loadLeetifyMatch(id, match, signal, fetcher = fetch) {
  return verifyMatch(match, await fetchLeetifyDetails(id,signal,fetcher));
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
export function formatMetric(value, kind = 'number') {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (kind === 'percentage') return number.format(value * 100) + '%';
  if (kind === 'time') return number.format(Math.round(value * 1000)) + ' ms';
  if (kind === 'seconds') return number.format(value) + ' s';
  if (kind === 'angle') return number.format(value) + '°';
  if (kind === 'rating') return (value > 0 ? '+' : '') + new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value * 100);
  if (kind === 'integer') return number.format(Math.round(value));
  return number.format(value);
}

export const metricGroups = [
  {title:'Desempenho', fields:[
    ['total_kills','Kills'],['total_assists','Assistências'],['total_deaths','Mortes'],['kd_ratio','K/D'],
    ['dpr','ADR','integer'],['total_damage','Dano total'],['mvps','MVPs'],['score','Score'],
    ['rounds_count','Rounds jogados'],['rounds_won','Rounds ganhos'],['rounds_lost','Rounds perdidos'],
    ['rounds_survived','Rounds sobrevividos'],['rounds_survived_percentage','Sobrevivência','percentage'],
    ['leetify_rating','Leetify Rating','rating'],['ct_leetify_rating','Leetify Rating (CT)','rating'],
    ['t_leetify_rating','Leetify Rating (T)','rating'],
  ]},
  {title:'Mira', fields:[
    ['total_hs_kills','Kills com headshot'],['accuracy','Precisão','percentage'],['accuracy_head','Precisão na cabeça','percentage'],
    ['accuracy_enemy_spotted','Precisão (inimigo avistado)','percentage'],['spray_accuracy','Precisão de spray','percentage'],
    ['reaction_time','Tempo até causar dano','time'],['preaim','Posicionamento da mira','angle'],
    ['counter_strafing_shots_good_ratio','Counter-strafing','percentage'],
    ['shots_fired','Disparos'],['shots_hit_foe','Acertos em inimigos'],['shots_hit_foe_head','Acertos na cabeça'],
  ]},
  {title:'Utilitários', fields:[
    ['flash_assist','Assistências por flash'],['flashbang_thrown','Flashes lançadas'],['flashbang_hit_foe','Inimigos cegados'],
    ['flashbang_hit_friend','Aliados cegados'],['flashbang_hit_foe_avg_duration','Tempo médio de cegueira inimiga','seconds'],
    ['flashbang_leading_to_kill','Flashes que geraram kill'],['he_thrown','HEs lançadas'],['he_foes_damage_avg','Dano médio de HE em inimigos'],
    ['he_friends_damage_avg','Dano médio de HE em aliados'],['smoke_thrown','Smokes lançadas'],['molotov_thrown','Molotovs lançadas'],
    ['utility_on_death_avg','Utilitários restantes ao morrer (média)'],
  ]},
  {title:'Trades e multikills', fields:[
    ['trade_kill_opportunities','Oportunidades de trade kill'],['trade_kill_attempts','Tentativas de trade kill'],
    ['trade_kills_succeed','Trade kills bem-sucedidas'],['trade_kills_success_percentage','Sucesso de trade kills','percentage'],
    ['traded_death_opportunities','Oportunidades de ter a morte trocada'],['traded_death_attempts','Tentativas de trocar sua morte'],
    ['traded_deaths_succeed','Mortes trocadas'],['traded_deaths_success_percentage','Sucesso de mortes trocadas','percentage'],
    ['multi1k','Rounds com 1 kill'],['multi2k','Rounds com 2 kills'],['multi3k','Rounds com 3 kills'],
    ['multi4k','Rounds com 4 kills'],['multi5k','Rounds com 5 kills'],
  ]},
];
