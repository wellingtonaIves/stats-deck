import { canonicalSteamMap, summarizeMaps } from './steam-maps.mjs';

let snapshot;
export async function readStats(endpoint, size) {
  if (!snapshot) {
    snapshot = fetch(new URL('data/stats.json', document.baseURI), { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error('Não foi possível carregar o arquivo de estatísticas.');
        return response.json();
      })
      .catch((error) => {
        snapshot = null;
        throw error;
      });
  }
  const data = await snapshot;
  const key = endpoint === '/match' ? 'matches' : endpoint.slice('/match/'.length);
  const groups = size === 0 && key === 'maps' ? [2, 3, 4, 5] : [size];
  const lists = groups.map(group => data.sizes[group] && data.sizes[group][key]);
  if (lists.some(list => !Array.isArray(list))) throw new Error('Arquivo de estatísticas incompatível.');
  const rawRows = lists.flat();
  const rows = key === 'maps' ? summarizeMaps(rawRows) : rawRows.map(row => {
    const map = canonicalSteamMap(row.map);
    return map === row.map ? row : { ...row, map };
  });
  return { rows, demo: data.demo === true, updatedAt: data.updatedAt };
}
