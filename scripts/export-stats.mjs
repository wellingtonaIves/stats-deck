import { writeFile, rename } from 'node:fs/promises';
const dest = new URL('../public/data/stats.json', import.meta.url);
if (process.argv[2] !== '--confirm-public-data') {
  console.error('Exportação cancelada. O JSON inclui apelidos, datas e estatísticas; revise antes de publicar. Use --confirm-public-data para gerar o arquivo.');
  process.exit(1);
}
const views = {
  matches: '',
  'top-kills': '/top-kills',
  'top-kda': '/top-kda',
  'total-kill': '/total-kill',
  maps: '/maps',
};
const fields = {
  matches: ['player','kills','assists','deaths','score','map','date','matchScore','validPlayersCount','result','won'],
  'top-kills': ['player','kills','assists','deaths','score','map','date','matchScore','validPlayersCount','result','won'],
  'top-kda': ['player','kills','assists','deaths','score','map','date','matchScore','validPlayersCount','kda','result','won'],
  'total-kill': ['player','kills','totalKills','assists','deaths','kda','matchesCount'],
  maps: ['map','matchesCount','victories','defeats','draws'],
};
const sizes = {};
for (let size = 2; size <= 5; size++) {
  sizes[size] = {};
  for (const [key, suffix] of Object.entries(views)) {
    const url = 'http://127.0.0.1:8080/match' + suffix + '?size=' + size;
    const result = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!result.ok) throw new Error(key + ' ' + size + ': HTTP ' + result.status);
    const rows = await result.json();
    if (!Array.isArray(rows)) throw new Error(key + ': esperava uma lista');
    sizes[size][key] = rows.map(row => Object.fromEntries(fields[key]
      .filter(field => Object.hasOwn(row, field)).map(field => [field, row[field]])));
  }
}
const tmp = new URL('../public/data/stats.json.tmp', import.meta.url);
await writeFile(tmp, JSON.stringify({ demo: false, updatedAt: new Date().toISOString(), sizes }, null, 2) + '\n');
await rename(tmp, dest);
console.log('Exportado para public/data/stats.json. Revise o diff antes de enviar ao GitHub.');
