// Itta! cloud: shared rules for the data, AI and map functions.
// Data lives in Netlify Blobs under these keys:
//   d/<collection>/<id>  a document (JSON)
//   a/<uid>              sha256 of that device account's secret key
//   meta/rev             changes on every write, so clients can skip unchanged syncs
//   r/<kind>/<hour>/<ip> rate-limit counters
import { createHash } from 'node:crypto';

export const COLS = ['profiles', 'pub', 'links', 'sends', 'reactions', 'usernames', 'vault'];
const OWN = new Set(['profiles', 'pub', 'links', 'sends', 'reactions', 'vault']);
const PRIVATE = new Set(['vault']); // never listed in sync, readable only by its owner
const ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const UID_RE = /^u[0-9a-f]{16}$/;
const KEY_RE = /^[0-9a-f]{32}$/;
const USER_RE = /^[a-z0-9_.]{3,20}$/;

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (code, error, status) => json({ error, code }, status);
const sha = s => createHash('sha256').update(s).digest('hex');

export const dist = (a, b, c, d) => {
  const R = 6371000, r = Math.PI / 180;
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// A device account is a random uid plus a secret key kept in the browser.
// The first write from a uid claims it; after that the key must match.
export async function auth(req, store, claim) {
  const uid = req.headers.get('x-itta-uid') || '', key = req.headers.get('x-itta-key') || '';
  if (!UID_RE.test(uid) || !KEY_RE.test(key)) return null;
  const k = 'a/' + uid, h = sha(key), cur = await store.get(k);
  if (cur == null) { if (!claim) return null; await store.set(k, h); return uid; }
  return cur === h ? uid : null;
}

function parsePath(p) {
  const m = /^([a-z]+)\/(.+)$/.exec(p || '');
  if (!m || !COLS.includes(m[1]) || !ID_RE.test(m[2])) return null;
  return { col: m[1], id: m[2], key: `d/${m[1]}/${m[2]}` };
}
const bump = store => store.set('meta/rev', Date.now().toString(36) + Math.random().toString(36).slice(2, 6));

export async function handleSync(req, store) {
  const want = new URL(req.url).searchParams.get('rev');
  const rev = (await store.get('meta/rev')) || '0';
  if (want && want === rev) return json({ same: true, rev });
  const { blobs } = await store.list({ prefix: 'd/' });
  const docs = {};
  for (const c of COLS) if (!PRIVATE.has(c)) docs[c] = {};
  await Promise.all(blobs.map(async b => {
    const [, c, ...rest] = b.key.split('/');
    if (!docs[c]) return;
    const v = await store.get(b.key, { type: 'json' });
    if (v != null) docs[c][rest.join('/')] = v;
  }));
  return json({ same: false, rev, docs });
}

export async function handleDoc(req, store) {
  const url = new URL(req.url), m = req.method;
  if (m === 'GET') {
    const p = parsePath(url.searchParams.get('path'));
    if (!p) return fail('invalid_argument', 'Bad path', 400);
    if (PRIVATE.has(p.col) && (await auth(req, store, false)) !== p.id) return fail('permission_denied', 'Private', 403);
    const v = await store.get(p.key, { type: 'json' });
    return json({ exists: v != null, data: v ?? null });
  }
  if (m !== 'PUT' && m !== 'DELETE') return fail('method', 'Method not allowed', 405);
  let body = {};
  if (m === 'PUT') {
    const txt = await req.text();
    if (txt.length > 1024 * 1024) return fail('too_large', 'Too large', 413);
    try { body = JSON.parse(txt); } catch { return fail('invalid_argument', 'Bad JSON', 400); }
  }
  const p = parsePath(m === 'PUT' ? body.path : url.searchParams.get('path'));
  if (!p) return fail('invalid_argument', 'Bad path', 400);
  if (m === 'PUT' && p.col !== 'vault' && JSON.stringify(body.data || {}).length > 256 * 1024) return fail('too_large', 'Too large', 413);
  const uid = await auth(req, store, m === 'PUT');
  if (!uid) return fail('unauthenticated', 'Not signed in', 401);
  const cur = await store.get(p.key, { type: 'json' });
  if (OWN.has(p.col)) {
    if (p.id !== uid) return fail('invalid_argument', 'You can only change your own data', 403);
  } else { // usernames/<name> = { uid }
    if (!USER_RE.test(p.id)) return fail('invalid_argument', 'Bad username', 400);
    if (cur && cur.uid !== uid) return fail('invalid_argument', 'That username is taken', 403);
  }
  if (m === 'DELETE') {
    if (cur != null) { await store.delete(p.key); await bump(store); }
    return json({ ok: true });
  }
  const d = body.data;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return fail('invalid_argument', 'Bad data', 400);
  if (p.col === 'usernames' && (d.uid !== uid || Object.keys(d).length !== 1)) return fail('invalid_argument', 'Bad data', 400);
  const next = body.merge && cur && typeof cur === 'object' ? { ...cur, ...d } : d;
  await store.setJSON(p.key, next);
  if (!PRIVATE.has(p.col)) await bump(store);
  return json({ ok: true });
}

// Rough per-IP hourly limit, so a public site can't run up your API bills.
export async function limit(store, kind, ip, max) {
  const h = Math.floor(Date.now() / 36e5), k = `r/${kind}/${h}/${String(ip || 'x').replace(/[^0-9a-fA-F:.]/g, '')}`;
  const n = +((await store.get(k)) || 0);
  if (n >= max) return false;
  await store.set(k, String(n + 1));
  return true;
}

// Geoapify forward geocoding. Returns null when the key is missing or nothing is found.
export async function geocode(text, bias) {
  const K = process.env.GEOAPIFY_API_KEY;
  if (!K || !text) return null;
  const u = new URL('https://api.geoapify.com/v1/geocode/search');
  u.searchParams.set('text', text.slice(0, 200));
  u.searchParams.set('format', 'json');
  u.searchParams.set('limit', '1');
  u.searchParams.set('lang', 'en');
  if (bias && isFinite(bias.lat) && isFinite(bias.lng)) u.searchParams.set('bias', `proximity:${bias.lng},${bias.lat}`);
  u.searchParams.set('apiKey', K);
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const x = (await res.json()).results?.[0];
    if (!x || !isFinite(x.lat) || !isFinite(x.lon)) return null;
    return {
      lat: x.lat, lng: x.lon, name: x.name || x.address_line1 || text,
      area: x.suburb || x.district || x.neighbourhood || x.quarter || x.city || '',
      city: x.city || '', country: x.country || '', conf: x.rank?.confidence ?? 0,
    };
  } catch { return null; }
}
