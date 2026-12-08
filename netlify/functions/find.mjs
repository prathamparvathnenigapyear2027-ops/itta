// "Find the place": Claude reads the reel's link, caption and screenshot,
// then Geoapify corrects the coordinates. The prompt is built here, so the
// public site can't be used to send any other request on your API key.
import { getStore } from '@netlify/blobs';
import { json, limit, geocode, dist } from '../lib/core.mjs';

export const config = { path: '/api/find' };
// The first parseable {...} in the reply (the model sometimes adds a sentence or a code fence).
function firstJson(t) {
  for (let i = t.indexOf('{'); i !== -1; i = t.indexOf('{', i + 1)) {
    let depth = 0, str = false, esc = false;
    for (let j = i; j < t.length; j++) {
      const c = t[j];
      if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) {
        try { return JSON.parse(t.slice(i, j + 1)); } catch { break; }
      }
    }
  }
  return null;
}
const s = (v, n) => String(v ?? '').slice(0, n);

const buildPrompt = ({ link, cap, city, country, img }) => `You identify the real-world place a short travel video (TikTok/Instagram reel) is about. The user is travelling in ${city || 'an unknown city'}, ${country || ''}, but the reel may be about anywhere.
Video link: ${link || '(none)'}
Caption: ${cap || '(not given)'}
${img ? 'A screenshot of the reel is attached: read any place name, location tag, sign, caption or text on screen.' : ''}
Use every clue you have: the account name or words in the link, the caption, and the screenshot.
Return ONLY a JSON object: {"found":true|false,"name":"short place name","area":"neighbourhood","city":"city","country":"country name in English","lat":number,"lng":number,"category":"temple|shrine|tower|food|cafe|sweets|crossing|shop|bar|park|view","sector":"food|sights|shopping|cafes|nightlife","open":"HH:MM or null","close":"HH:MM or null","always_open":true|false,"famous_landmark":true|false,"confidence":"high|medium|low"}
Use your best knowledge of the real coordinates and usual opening hours; use null for hours you don't know. If only a neighbourhood is named, use its centre with confidence "low". If you cannot tell, return {"found":false}.`;

async function refine(r) {
  const has = isFinite(+r.lat) && isFinite(+r.lng) && r.lat !== null && r.lng !== null;
  const g = await geocode([r.name, r.area, r.city, r.country].filter(Boolean).join(', '), has ? { lat: +r.lat, lng: +r.lng } : null);
  if (!g || g.conf < 0.5) return r;
  if (has && dist(+r.lat, +r.lng, g.lat, g.lng) > 25000) return r; // Geoapify picked somewhere else; keep Claude's guess
  return { ...r, lat: g.lat, lng: g.lng, area: r.area || g.area, city: r.city || g.city, country: r.country || g.country,
    confidence: has ? r.confidence : 'medium', geocoded: true };
}

export default async (req, context) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const KEY = process.env.ANTHROPIC_API_KEY;
  if (!KEY) return json({ error: 'The place finder isn’t set up yet', code: 'unavailable' }, 503);
  let b;
  try { b = await req.json(); } catch { return json({ error: 'Bad JSON' }, 400); }
  const link = s(b.link, 400), cap = s(b.caption, 800), city = s(b.city, 60), country = s(b.country, 60);
  const img = b.image && /^image\/(jpeg|png|webp|gif)$/.test(b.image.media_type) && typeof b.image.data === 'string' && b.image.data.length < 4.5e6 ? b.image : null;
  if (!link && !cap && !img) return json({ error: 'Nothing to look up' }, 400);

  const store = getStore({ name: 'itta', consistency: 'strong' });
  if (!(await limit(store, 'find', context.ip, Number(process.env.FIND_LIMIT_PER_HOUR || 30))))
    return json({ error: 'Too many lookups, try again later', code: 'rate_limited' }, 429);

  const content = [];
  if (img) content.push({ type: 'image', source: { type: 'base64', media_type: img.media_type, data: img.data } });
  content.push({ type: 'text', text: buildPrompt({ link, cap, city, country, img }) });
  let r;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: AbortSignal.timeout(9000),
      headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 500, messages: [{ role: 'user', content }] }),
    });
    if (res.status === 429 || res.status === 529) return json({ error: 'The AI is busy', code: 'rate_limited' }, 429);
    if (!res.ok) { const tx = (await res.text()).slice(0, 500); console.error('anthropic', res.status, tx); return json({ error: `AI error ${res.status}: ${tx.slice(0, 200)}`, code: 'upstream' }, 502); }
    const t = ((await res.json()).content || []).filter(x => x.type === 'text').map(x => x.text).join('');
    r = firstJson(t);
    if (!r) { console.error('find: no JSON in reply', t.slice(0, 300)); r = { found: false }; }
  } catch (e) {
    if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) return json({ error: 'Took too long', code: 'timeout' }, 504);
    console.error('find failed', e && e.message);
    return json({ error: 'AI error: ' + (e && e.message || 'unknown'), code: 'upstream' }, 502);
  }
  if (r && r.found) r = await refine(r);
  return json({ result: r });
};
