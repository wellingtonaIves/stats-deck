const loopback = new Set(['localhost', '127.0.0.1']);

function cleanBase(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url;
  } catch { return null; }
}

export function rankingEndpoint(value, pageHost, pages = false) {
  const url = cleanBase(value);
  if (!url) return '';
  if (loopback.has(url.hostname)) {
    return !pages && loopback.has(pageHost) && url.protocol === 'http:' ? url.origin + '/ranking' : '';
  }
  return url.protocol === 'https:' ? url.origin + '/ranking' : '';
}

export function requirePagesRankingUrl(value) {
  if (!rankingEndpoint(value, '', true)) {
    throw new Error('Defina a variável VUE_APP_UTILITY_API_URL com a URL base HTTPS do Worker nas variáveis do GitHub Actions.');
  }
}
