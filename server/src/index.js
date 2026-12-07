// Cloudflare Workers の入口。データは Cloudflare D1（無料のデータベース）に保存する
import { handle } from './app.js';

const d1Store = (db) => ({
  async getUser(uid) {
    const r = await db.prepare('SELECT uid, secret_hash, state, ver FROM users WHERE uid = ?').bind(uid).first();
    return r && { uid: r.uid, secretHash: r.secret_hash, state: JSON.parse(r.state), ver: r.ver };
  },
  createUser: (uid, secretHash, state) =>
    db.prepare('INSERT INTO users (uid, secret_hash, state, ver, created) VALUES (?, ?, ?, 0, ?)').bind(uid, secretHash, JSON.stringify(state), new Date().toISOString()).run(),
  async saveUser(uid, state, ver) {
    const r = await db.prepare('UPDATE users SET state = ?, ver = ver + 1 WHERE uid = ? AND ver = ?').bind(JSON.stringify(state), uid, ver).run();
    return r.meta.changes === 1;
  },
  async claimReward(txid, uid, kind, ts) {
    const r = await db.prepare('INSERT OR IGNORE INTO rewards (txid, uid, kind, ts) VALUES (?, ?, ?, ?)').bind(txid, uid, kind, ts).run();
    return r.meta.changes === 1;
  },
  async countRewards(uid) {
    return (await db.prepare('SELECT COUNT(*) AS n FROM rewards WHERE uid = ?').bind(uid).first()).n;
  },
  addRequest: (q) =>
    db.prepare("INSERT INTO requests (id, uid, yen, pt, date, status) VALUES (?, ?, ?, ?, ?, 'new')").bind(q.id, q.uid, q.yen, q.pt, q.date).run(),
  getRequest: (id) => db.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first(),
  setRequest: (id, status) => db.prepare('UPDATE requests SET status = ? WHERE id = ?').bind(status, id).run(),
  async listRequests(status) {
    return (await db.prepare('SELECT * FROM requests WHERE status = ? ORDER BY date').bind(status).all()).results;
  },
});

export default {
  fetch: (req, env) => handle(req, { store: d1Store(env.DB), adminKey: env.ADMIN_KEY, pubId: env.ADMOB_PUB_ID }),
};
