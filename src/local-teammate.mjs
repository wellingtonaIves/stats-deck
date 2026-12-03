import { verifyMatch } from './leetify.mjs';

const nameKey = value => String(value || '').normalize('NFC').trim().toLowerCase();

export function confirmLocalTeammate(match, detail, { steamId, anchor, player, allowAlias = false }) {
  if (!/^\d{17}$/.test(steamId) || !nameKey(anchor) || !nameKey(player) ||
      match.players.length >= 5 || match.players.some(name => nameKey(name) === nameKey(player))) {
    throw new Error('Invalid local teammate or group already full.');
  }
  const groupRows = verifyMatch(match,detail);
  const reference = groupRows.find(row => nameKey(row.name) === nameKey(anchor));
  const candidates = detail.stats.filter(row => String(row.steam64_id) === steamId);
  const teammate = candidates[0];
  if (!reference || !Number.isInteger(reference.initial_team_number) || candidates.length !== 1 ||
      teammate.initial_team_number !== reference.initial_team_number || (!allowAlias && nameKey(teammate.name) !== nameKey(player))) {
    throw new Error('Could not confirm the teammate on the same team.');
  }
  return {players:[...match.players,player], rows:[...groupRows,{...teammate,name:player}]};
}
