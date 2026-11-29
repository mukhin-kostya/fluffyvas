export function serviceEndpoint(value) {
  let url;
  try { url = new URL(value ?? ''); } catch { throw new Error('SERVICE_ORIGIN_REQUIRED'); }
  const forbidden = ['example.com', 'example.org', 'example.net', 'localhost', '127.0.0.1'];
  if (url.protocol !== 'https:' || url.origin !== value || url.username || url.password || url.pathname !== '/' || url.search || url.hash || forbidden.some(host => url.hostname === host || url.hostname.endsWith('.' + host)) || /\.(invalid|test|localhost)$/.test(url.hostname)) throw new Error('SERVICE_ORIGIN_INVALID');
  return 'wss://' + url.host + '/v2/socket';
}
