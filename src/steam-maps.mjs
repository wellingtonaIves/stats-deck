// The original Premier export sometimes retained only the first word of the map name.
export function canonicalSteamMap(map) {
  return /^dust(?:\s*(?:2|ii))?$/i.test(typeof map === 'string' ? map.trim() : '') ? 'Dust II' : map;
}

export function summarizeMaps(rows) {
  const maps = new Map();
  const fields = ['matchesCount', 'victories', 'defeats', 'draws'];
  for (const row of rows) {
    const map = canonicalSteamMap(row.map);
    const summary = maps.get(map) || { map, matchesCount: 0, victories: 0, defeats: 0, draws: 0 };
    for (const field of fields) summary[field] += Number(row[field]) || 0;
    maps.set(map, summary);
  }
  return [...maps.values()].sort((a, b) => b.matchesCount - a.matchesCount);
}
