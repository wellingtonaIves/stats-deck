const pattern = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/;
export function isLocalMatchDate(value) {
  return typeof value === 'string' && pattern.test(value);
}
export function dateSortValue(value) {
  if (!value) return 0;
  const parts = typeof value === 'string' && value.match(pattern);
  if (parts) return Date.UTC(+parts[3], +parts[2] - 1, +parts[1], +parts[4], +parts[5]);
  const valueMs = new Date(value).getTime();
  return Number.isFinite(valueMs) ? valueMs : 0;
}
