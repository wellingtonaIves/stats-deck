const labels = {
  adr:[['de dano','de dano'],['round','rounds']],
  hs:[['headshot','headshots'],['kill','kills']],
  trade:[['trade','trades'],['oportunidade','oportunidades']],
  'multi-2plus':[['round com 2+ kills','rounds com 2+ kills'],['round','rounds']],
  multi:[['round com 3+ kills','rounds com 3+ kills'],['round','rounds']],
  assist:[['assistência por flash','assistências por flash'],['round','rounds']],
  blind:[['inimigo cegado','inimigos cegados'],['flash','flashes']],
  'friendly-blind':[['aliado cegado','aliados cegados'],['flash','flashes']],
  'flash-kill':[['flash que gerou kill','flashes que geraram kill'],['round','rounds']],
  smoke:[['smoke arremessada','smokes arremessadas'],['round','rounds']],
  molotov:[['molotov arremessada','molotovs arremessadas'],['round','rounds']],
  'he-thrown':[['HE arremessada','HEs arremessadas'],['round','rounds']],
};
const number = new Intl.NumberFormat('pt-BR');
export const supportsCounts = id => Object.prototype.hasOwnProperty.call(labels, id);
export const roundedRate = (total, base, scale) => Number((total / base * scale).toFixed(2));

// Older snapshots have a percentage and a sample for trade and HS. With sample < 10,000,
// consecutive counts differ by more than one hundredth of a percent, so it is unique.
export function legacyCounts(id, row) {
  const {value,sample} = row;
  if (!['hs','trade'].includes(id) || !Number.isInteger(sample) || sample < 1 || sample >= 10000 ||
      !Number.isFinite(value) || value < 0 || value > 100) return null;
  const total = Math.round(value * sample / 100);
  return roundedRate(total,sample,100) === value ? [total,sample] : null;
}

export function describeCounts(id, row) {
  if (!supportsCounts(id) || !row.available) return '';
  const counts = row.counts || legacyCounts(id,row);
  if (!counts) return '';
  const [total,base] = counts;
  const [volume,denominator] = labels[id];
  return number.format(total) + ' ' + volume[total === 1 ? 0 : 1] +
    ' em ' + number.format(base) + ' ' + denominator[base === 1 ? 0 : 1];
}
