// Typed place names ("Tokyo Tower", "Asakusa") → coordinates, via Geoapify.
import { getStore } from '@netlify/blobs';
import { json, limit, geocode } from '../lib/core.mjs';

export const config = { path: '/api/geo' };
export default async (req, context) => {
  if (!process.env.GEOAPIFY_API_KEY) return json({ found: false, error: 'Map search isn’t set up', code: 'unavailable' }, 503);
  const u = new URL(req.url), text = (u.searchParams.get('text') || '').trim();
  if (!text) return json({ found: false });
  const store = getStore({ name: 'itta', consistency: 'strong' });
  if (!(await limit(store, 'geo', context.ip, Number(process.env.GEO_LIMIT_PER_HOUR || 200))))
    return json({ found: false, error: 'Too many searches', code: 'rate_limited' }, 429);
  const g = await geocode(text, { lat: +u.searchParams.get('lat'), lng: +u.searchParams.get('lng') });
  return json(g ? { found: true, ...g } : { found: false });
};
