// 「サーバーあり」で見た目を確かめる： node server.js → http://127.0.0.1:8770/?quick
// 本物のサーバーと同じ中身（server/src/app.js）を、メモリの中のデータベースで動かす。止めるとデータは消える
// 動画のポイントはGoogleの知らせが来ないとふえないので、この確認版では「少しあとでふえるよ」になる（正しい動き）
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../../server/src/app.js';

const PORT = 8770;
const here = dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [join(here, 'build.js')], { env: { ...process.env, PREVIEW_SERVER: `http://127.0.0.1:${PORT}` }, stdio: 'inherit' });

const users = new Map(), rewards = new Map(), requests = new Map();
const store = {
  getUser: async (uid) => (users.has(uid) ? structuredClone(users.get(uid)) : null),
  createUser: async (uid, secretHash, state) => users.set(uid, { uid, secretHash, state, ver: 0 }),
  saveUser: async (uid, state, ver) => (users.get(uid).ver === ver ? (users.set(uid, { ...users.get(uid), state, ver: ver + 1 }), true) : false),
  claimReward: async (txid, uid, kind) => (rewards.has(txid) ? false : (rewards.set(txid, { uid, kind }), true)),
  countRewards: async (uid) => [...rewards.values()].filter((r) => r.uid === uid).length,
  addRequest: async (q) => requests.set(q.id, { ...q, status: 'new' }),
  getRequest: async (id) => requests.get(id) ?? null,
  setRequest: async (id, status) => requests.set(id, { ...requests.get(id), status }),
  listRequests: async (status) => [...requests.values()].filter((q) => q.status === status),
};

createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/' || path === '/app.js') {
    const file = path === '/' ? 'index.html' : 'app.js';
    res.writeHead(200, { 'content-type': file.endsWith('html') ? 'text/html; charset=utf-8' : 'text/javascript' });
    return res.end(readFileSync(join(here, 'dist', file)));
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await handle(new Request(`http://127.0.0.1:${PORT}${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), { store, adminKey: 'test', pubId: 'pub-test' });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, '127.0.0.1', () => console.log(`サーバーあり確認版 → http://127.0.0.1:${PORT}/?quick （管理画面 /admin のパスワードは test）`));
