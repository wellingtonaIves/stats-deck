export function summarizeClutches(data, groupSize = 0) {
  const matches = new Map();
  const ids = new Set();
  for (const m of data.matches) {
    if (!Number.isInteger(m.groupSize) || m.groupSize < 2 || m.groupSize > 5 ||
        !Array.isArray(m.players) || m.players.length !== m.groupSize) throw new Error('Invalid replay group');
    const key = m.id || [m.date, m.map, m.score].join('|');
    if (ids.has(key)) throw new Error('Duplicate replay');
    ids.add(key);
    const sameMatch = new Set();
    for (const p of m.players) {
      if (typeof p.name !== 'string' || !p.name.trim() ||
          !['wins', 'losses', 'saves'].every(k => Number.isSafeInteger(p[k]) && p[k] >= 0)) throw new Error('Invalid replay player');
      const nick = p.name.trim().toLowerCase();
      if (sameMatch.has(nick)) throw new Error('Duplicate replay player');
      sameMatch.add(nick);
    }
    if (groupSize === 0 || groupSize === m.groupSize) matches.set(key, m);
  }
  const totals = { wins: 0, losses: 0, saves: 0 };
  const players = new Map();
  for (const m of matches.values()) {
    for (const p of m.players) {
      const key = p.name.trim().toLowerCase();
      if (!players.has(key)) players.set(key, {name: p.name, matches: 0, wins: 0, losses: 0, saves: 0});
      const row = players.get(key);
      row.matches++;
      for (const kind of Object.keys(totals)) {
        row[kind] += p[kind];
        totals[kind] += p[kind];
      }
    }
  }
  const participants = [...players.values()].map(p => ({...p, attempts: p.wins + p.losses + p.saves}));
  const boards = Object.fromEntries(Object.keys(totals).map(key => {
    const list = participants.filter(p => p[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name, 'pt-BR'));
    let place = 0;
    return [key, list.map((p,i) => {
      if (i === 0 || list[i - 1][key] !== p[key]) place = i + 1;
      return { ...p, place };
    })];
  }));
  return { matchCount: matches.size, playerCount: participants.length, totals,
    attempts: totals.wins + totals.losses + totals.saves, boards };
}