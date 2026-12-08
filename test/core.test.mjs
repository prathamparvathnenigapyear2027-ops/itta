import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleDoc, handleSync } from '../netlify/lib/core.mjs';

const mem = () => {
  const m = new Map();
  return {
    async get(k, o) { if (!m.has(k)) return null; const v = m.get(k); return o?.type === 'json' ? JSON.parse(v) : v; },
    async set(k, v) { m.set(k, String(v)); },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); },
    async delete(k) { m.delete(k); },
    async list({ prefix }) { return { blobs: [...m.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }; },
  };
};
const A = { uid: 'u' + 'a'.repeat(16), key: '1'.repeat(32) };
const B = { uid: 'u' + 'b'.repeat(16), key: '2'.repeat(32) };
const req = (who, method, q, body) => new Request('https://x/api/doc' + (q || ''), {
  method, headers: who ? { 'x-itta-uid': who.uid, 'x-itta-key': who.key } : {}, body: body ? JSON.stringify(body) : undefined,
});
const put = (st, who, path, data, merge) => handleDoc(req(who, 'PUT', '', { path, data, merge }), st);
const get = async (st, who, path) => (await handleDoc(req(who, 'GET', '?path=' + encodeURIComponent(path)), st)).json();

test('own documents, usernames and sync', async () => {
  const st = mem();
  assert.equal((await put(st, A, 'profiles/' + A.uid, { username: 'ana', code: 'X' })).status, 200);
  assert.equal((await put(st, A, 'profiles/' + B.uid, { username: 'evil' })).status, 403, 'cannot write someone else’s profile');
  assert.equal((await put(st, { ...A, key: '9'.repeat(32) }, 'profiles/' + A.uid, { x: 1 })).status, 401, 'wrong key refused');
  assert.equal((await put(st, A, 'usernames/ana', { uid: A.uid })).status, 200);
  assert.equal((await put(st, B, 'usernames/ana', { uid: B.uid })).status, 403, 'taken username refused');
  assert.equal((await put(st, B, 'usernames/Bad Name', { uid: B.uid })).status, 400);
  assert.equal((await put(st, A, 'profiles/' + A.uid, { share: false }, true)).status, 200);
  assert.deepEqual((await get(st, null, 'profiles/' + A.uid)).data, { username: 'ana', code: 'X', share: false });
  const s1 = await (await handleSync(new Request('https://x/api/sync'), st)).json();
  assert.equal(s1.docs.profiles[A.uid].username, 'ana');
  assert.equal(s1.docs.usernames.ana.uid, A.uid);
  const s2 = await (await handleSync(new Request('https://x/api/sync?rev=' + s1.rev), st)).json();
  assert.equal(s2.same, true, 'unchanged data skipped');
});

test('vault is private to its owner', async () => {
  const st = mem();
  assert.equal((await put(st, A, 'vault/' + A.uid, { s: { ghosts: [{ id: 'g1' }] } })).status, 200);
  assert.equal((await get(st, A, 'vault/' + A.uid)).data.s.ghosts[0].id, 'g1');
  assert.equal((await get(st, B, 'vault/' + A.uid)).code, 'permission_denied');
  assert.equal((await get(st, null, 'vault/' + A.uid)).code, 'permission_denied');
  const s = await (await handleSync(new Request('https://x/api/sync'), st)).json();
  assert.equal(s.docs.vault, undefined, 'vault never listed');
});

test('delete only your own', async () => {
  const st = mem();
  await put(st, A, 'pub/' + A.uid, { stamps: [] });
  await put(st, B, 'pub/' + B.uid, { stamps: [] });
  assert.equal((await handleDoc(req(A, 'DELETE', '?path=pub/' + B.uid), st)).status, 403);
  assert.equal((await handleDoc(req(A, 'DELETE', '?path=pub/' + A.uid), st)).status, 200);
  assert.equal((await get(st, null, 'pub/' + A.uid)).exists, false);
  assert.equal((await get(st, null, 'pub/' + B.uid)).exists, true);
});
