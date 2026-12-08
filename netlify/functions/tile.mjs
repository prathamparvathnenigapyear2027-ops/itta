// Map tiles from Geoapify, served from your own site so the key stays secret.
// Netlify's CDN keeps each tile for 30 days, so repeat views cost nothing.
export const config = { path: '/api/tile/:z/:x/:y' };

export default async (req, context) => {
  const K = process.env.GEOAPIFY_API_KEY;
  const { z, x, y } = context.params || {};
  const Z = +z, X = +x, Y = +y, n = 2 ** Z;
  const bad = (status, msg) => new Response(msg, { status, headers: { 'cache-control': 'no-store' } });
  if (!K) return bad(503, 'Map tiles are not set up');
  if (![Z, X, Y].every(Number.isInteger) || Z < 2 || Z > 19 || X < 0 || Y < 0 || X >= n || Y >= n) return bad(400, 'Bad tile');
  const style = (process.env.GEOAPIFY_MAP_STYLE || 'positron').replace(/[^a-z0-9-]/g, '');
  try {
    const res = await fetch(`https://maps.geoapify.com/v1/tile/${style}/${Z}/${X}/${Y}@2x.png?apiKey=${encodeURIComponent(K)}`,
      { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return bad(502, 'Tile error ' + res.status);
    return new Response(await res.arrayBuffer(), {
      headers: {
        'content-type': res.headers.get('content-type') || 'image/png',
        'cache-control': 'public, max-age=604800',
        'netlify-cdn-cache-control': 'public, max-age=2592000, durable',
      },
    });
  } catch {
    return bad(504, 'Tile timeout');
  }
};
