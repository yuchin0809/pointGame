-- データベースの表。最初に1回だけ流す（README「サーバーの準備」）
CREATE TABLE IF NOT EXISTS users (uid TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, state TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 0, created TEXT);
-- Googleが「見た」と知らせてきた動画。同じ知らせを2回数えないように transaction_id で区別する
CREATE TABLE IF NOT EXISTS rewards (txid TEXT PRIMARY KEY, uid TEXT NOT NULL, kind TEXT, ts INTEGER);
CREATE INDEX IF NOT EXISTS rewards_uid ON rewards (uid);
CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, uid TEXT NOT NULL, yen INTEGER NOT NULL, pt INTEGER NOT NULL, date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new');
