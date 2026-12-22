// Cloudflare Static Assets serves a full 200 even for Range. Safari needs
// a 206 byte slice to initialize and seek its native audio media elements.
const AUDIO = /^\/audio\/(?:arena-(?:loop|fx)|speaker-check|court-(?:board|floor|rim|net)(?:-soft)?)-v[0-9]+\.mp3$/;
const MAX_MEDIA_BYTES = 256 * 1024;

function parseRange(value, size) {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!m || (!m[1] && !m[2])) return null; // Ignore unsupported or multi-range syntax.
  if (!size) return false;
  const start = m[1] ? Number(m[1]) : null;
  const end = m[2] ? Number(m[2]) : null;
  if (start === null) return end === 0 ? false : [Math.max(0, size - end), size - 1];
  if (start >= size || (end !== null && end < start)) return false;
  return [start, Math.min(end ?? size - 1, size - 1)];
}

function acceptsValidator(ifRange, headers) {
  if (!ifRange) return true;
  if (ifRange.startsWith('"')) return ifRange === headers.get('ETag');
  if (ifRange.startsWith('W/')) return false;
  const time = Date.parse(ifRange);
  const changed = Date.parse(headers.get('Last-Modified') || '');
  return Number.isFinite(time) && Number.isFinite(changed) && time === changed;
}

async function serveAudio(request, assets) {
  const range = request.method === 'GET' ? request.headers.get('Range') : null;
  if (!range) {
    const source = await assets.fetch(request);
    if (!source.ok && source.status !== 304) return source;
    const headers = new Headers(source.headers);
    headers.set('Accept-Ranges', 'bytes');
    return new Response(request.method === 'HEAD' ? null : source.body, {
      status: source.status, statusText: source.statusText, headers,
    });
  }
  const input = new Headers(request.headers);
  for (const key of ['Range','If-Range','If-None-Match','If-Modified-Since','If-Match','If-Unmodified-Since']) {
    input.delete(key);
  }
  input.set('Accept-Encoding', 'identity');
  const source = await assets.fetch(new Request(request.url, {headers: input}));
  if (source.status !== 200) return source;
  const headers = new Headers(source.headers);
  headers.set('Accept-Ranges', 'bytes');
  const full = () => new Response(source.body, {status: 200, headers});
  const declared = Number(headers.get('Content-Length'));
  if (declared > MAX_MEDIA_BYTES || !acceptsValidator(request.headers.get('If-Range'),headers)) return full();
  if (!/^bytes=\d*-\d*$/i.test(range.trim())) return full();
  const body = await source.arrayBuffer();
  const size = body.byteLength;
  headers.delete('Content-Encoding');
  headers.delete('Transfer-Encoding');
  headers.set('Content-Length', String(size));
  const bounds = size <= MAX_MEDIA_BYTES ? parseRange(range, size) : null;
  if (bounds === null) return new Response(body, {status: 200, headers});
  if (bounds === false) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.set('Content-Length', '0');
    headers.set('Cache-Control', 'no-store');
    return new Response(null, {status: 416, headers});
  }
  const [start,end] = bounds;
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end-start+1));
  return new Response(body.slice(start,end+1), {status: 206, headers});
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz') return Response.json({ status: 'ok' });
    if (env.ASSETS) {
      if (AUDIO.test(pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
        return serveAudio(request, env.ASSETS);
      }
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found\n', { status: 404 });
  },
};
