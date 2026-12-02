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
  const rows = data.sizes[size] && data.sizes[size][key];
  if (!Array.isArray(rows)) throw new Error('Arquivo de estatísticas incompatível.');
  return { rows, demo: data.demo === true, updatedAt: data.updatedAt };
}
