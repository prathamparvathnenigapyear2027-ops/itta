// Itta! on the web: stands in for Claude's artifact runtime (window.claude.use)
// so the same app code runs on Netlify. Accounts are per device (a random id and
// secret key in this browser); data lives in Netlify Blobs through /api/*.
(() => {
  const LS = 'itta-device';
  const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  const CODE_RE = /^(u[0-9a-f]{16})\.([0-9a-f]{32})$/;
  let ID = null;
  try { ID = JSON.parse(localStorage.getItem(LS)); } catch (_) {}
  if (!ID || !/^u[0-9a-f]{16}$/.test(ID.uid || '') || !/^[0-9a-f]{32}$/.test(ID.key || '')) {
    ID = { uid: 'u' + hex(8), key: hex(16) };
    try { localStorage.setItem(LS, JSON.stringify(ID)); } catch (_) {}
  }

  async function api(path, opt = {}) {
    const res = await fetch('/api/' + path, {
      ...opt,
      headers: { 'content-type': 'application/json', 'x-itta-uid': ID.uid, 'x-itta-key': ID.key, ...(opt.headers || {}) },
    });
    let j = null;
    try { j = await res.json(); } catch (_) {}
    if (!res.ok) {
      const e = new Error((j && j.error) || 'HTTP ' + res.status);
      e.code = (j && j.code) || (res.status === 429 ? 'rate_limited' : res.status === 504 ? 'timeout' : 'http_' + res.status);
      throw e;
    }
    return j;
  }

  /* ---------- shared data: documents + live collections (polled) ---------- */
  let cache = null, rev = '', subs = new Set(), pollT = 0, inflight = null;
  const snap = s => {
    const all = (cache && cache[s.col]) || {};
    const docs = Object.entries(all)
      .filter(([, d]) => !s.where || (Array.isArray(d && d[s.where.f]) && d[s.where.f].includes(s.where.v)))
      .map(([id, d]) => ({ id, exists: true, data: () => d }));
    return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
  };
  const emit = () => subs.forEach(s => { try { s.cb(snap(s)); } catch (e) { console.error(e); } });
  function sync(force) {
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const j = await api('sync' + (rev && !force ? '?rev=' + encodeURIComponent(rev) : ''));
        if (!j.same || !cache) { cache = j.docs || {}; rev = j.rev; emit(); }
      } catch (e) { subs.forEach(s => { try { s.err && s.err(e); } catch (_) {} }); }
      finally { inflight = null; }
    })();
    return inflight;
  }
  function poll() {
    clearTimeout(pollT);
    if (!subs.size) return;
    pollT = setTimeout(async () => { if (!document.hidden) await sync(); poll(); }, 6000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && subs.size) { sync(); poll(); } });
  function subscribe(col, where, cb, err) {
    const s = { col, where, cb, err };
    subs.add(s);
    if (cache) setTimeout(() => subs.has(s) && cb(snap(s)), 0); else sync();
    poll();
    return () => { subs.delete(s); if (!subs.size) clearTimeout(pollT); };
  }
  const local = (path, fn) => {
    const [c, id] = path.split('/');
    if (!cache || !cache[c]) return;
    fn(cache[c], id);
    emit();
  };
  const db = {
    doc(path) {
      return {
        async get() { const j = await api('doc?path=' + encodeURIComponent(path)); return { exists: !!j.exists, data: () => j.data }; },
        async set(data) { await api('doc', { method: 'PUT', body: JSON.stringify({ path, data }) }); local(path, (c, id) => { c[id] = data; }); sync(true); },
        async update(data) { await api('doc', { method: 'PUT', body: JSON.stringify({ path, data, merge: true }) }); local(path, (c, id) => { c[id] = { ...(c[id] || {}), ...data }; }); sync(true); },
        async delete() { await api('doc?path=' + encodeURIComponent(path), { method: 'DELETE' }); local(path, (c, id) => { delete c[id]; }); sync(true); },
        async acquire() { return { acquired: true }; }, // the server refuses a username someone else holds
      };
    },
    collection(col) {
      return {
        onSnapshot: (cb, err) => subscribe(col, null, cb, err),
        where: (f, op, v) => ({ onSnapshot: (cb, err) => subscribe(col, { f, v }, cb, err) }),
      };
    },
  };

  /* ---------- identity ---------- */
  const PAL = ['#D85A4B', '#557A5C', '#4A6C86', '#A86F40', '#B9473F', '#6B5B95', '#3E7A8C'];
  const hash = v => { let h = 7; for (const ch of String(v)) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; };
  const user = {
    id: async () => ID.uid,
    can: async () => true,
    me: async () => ({ name: '', avatarUrl: '' }),
    profiles: async ids => Object.fromEntries((ids || []).map(u => [u, { color: PAL[hash(u) % PAL.length] }])),
  };

  /* ---------- AI place finder ---------- */
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82).split(',')[1] };
    } catch (_) { return null; } finally { URL.revokeObjectURL(url); }
  }
  const sample = {
    limits: async () => ({ images: true }),
    async json(_prompt, o = {}) {
      const f = o.fields || {};
      const image = o.images && o.images[0] ? await shrink(o.images[0]) : null;
      const j = await api('find', { method: 'POST', signal: o.signal,
        body: JSON.stringify({ link: f.link || '', caption: f.cap || '', city: f.city || '', country: f.country || '', image }) });
      return j.result || { found: false };
    },
  };

  /* ---------- the runtime the app looks for ---------- */
  window.claude = {
    async use(name) {
      if (name === 'user') return user;
      if (name === 'sample') return sample;
      if (name === 'db') { try { await sync(true); return db; } catch (_) { return null; } }
      throw Object.assign(new Error('Not available on the web'), { code: 'unavailable' }); // downloads: the app falls back to a normal link
    },
  };

  /* ---------- Netlify badge: tell the CSS when it's on screen ---------- */
  const markBadge = () => document.documentElement.classList.toggle('nlb', !!document.getElementById('nl-badge-frame'));
  const watchBadge = () => { markBadge(); new MutationObserver(markBadge).observe(document.body, { childList: true }); };
  if (document.body) watchBadge(); else document.addEventListener('DOMContentLoaded', watchBadge);

  /* ---------- extras for the web build ---------- */
  window.ittaGeo = async (text, lat, lng) => {
    try {
      const j = await api('geo?' + new URLSearchParams({ text, lat: String(lat ?? ''), lng: String(lng ?? '') }));
      return j && j.found ? j : null;
    } catch (_) { return null; }
  };
  window.ittaDevice = {
    code: () => ID.uid + '.' + ID.key,
    adopt(code) {
      const m = CODE_RE.exec(String(code || '').trim());
      if (!m) return false;
      try { localStorage.setItem(LS, JSON.stringify({ uid: m[1], key: m[2] })); } catch (_) { return false; }
      return true;
    },
  };
})();
