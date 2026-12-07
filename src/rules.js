// ポイントのルール。100pt = 1円（数字が大きいほうが、たまってる感じがするため）
export const RULES = {
  ptPerYen: 100,
  loginPt: 10,
  streakDays: 7, // 7日連続ごとにボーナス
  streakBonusPt: 100,
  gamePt: 10,
  gamePerDay: 200, // ゲームのポイントは1日200回まで（自動で連打するズル対策）
  gameMinSec: 15, // 前のゲームから15秒たってないとポイントなし（同上）
  videoPt: 50,
  videoPerDay: 30, // 動画は1日30本まで（2026-12-07に10本から変更）
  minExchangePt: 50000, // 500円分から交換
  exchangeYen: [500, 1000, 3000], // Amazonギフトカードの金額
  keepRequests: 10, // 交換の履歴はスマホに10件まで残す
  expireDays: 180, // 最後に使った日から
};

export const emptyState = () => ({
  points: 0, lastLogin: null, streak: 0, lastActive: null, videoDay: null, videoCount: 0,
  uid: null, requests: [], loginX2Day: null,
  gameDay: null, gameCount: 0, lastGameAt: 0, gameSeq: 0, doubledSeq: 0,
});

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// 期限切れならポイントを0にして、今日を「最後に使った日」にする
function touch(s, today) {
  const expired = s.lastActive && daysBetween(s.lastActive, today) > RULES.expireDays;
  return { ...s, points: expired ? 0 : s.points, lastActive: today };
}

// サーバーありのときは、サーバーが日本時間の日付で呼ぶ（端末の日付をずらすズルが効かない）
export function login(prev, today) {
  const s = touch(prev, today);
  if (s.lastLogin === today) return { state: s, gained: 0 };
  const streak = s.lastLogin && daysBetween(s.lastLogin, today) === 1 ? s.streak + 1 : 1;
  const gained = loginGain(streak);
  return { state: { ...s, lastLogin: today, streak, points: s.points + gained }, gained };
}

const loginGain = (streak) => RULES.loginPt + (streak % RULES.streakDays === 0 ? RULES.streakBonusPt : 0);

// 動画を見たら、今日のログボをもう1回分（＝2倍）。1日1回だけ
export const canDoubleLogin = (s, today) => s.lastLogin === today && s.loginX2Day !== today;
export function doubleLogin(prev, today) {
  const s = touch(prev, today);
  if (!canDoubleLogin(s, today)) return { state: s, gained: 0 };
  const gained = loginGain(s.streak);
  return { state: { ...s, loginX2Day: today, points: s.points + gained }, gained };
}

export function addGame(prev, today, now = Date.now()) {
  const s = touch(prev, today);
  const count = s.gameDay === today ? s.gameCount : 0;
  if (count >= RULES.gamePerDay || now - s.lastGameAt < RULES.gameMinSec * 1000) return { state: { ...s, lastGameAt: now }, gained: 0 };
  return {
    state: { ...s, points: s.points + RULES.gamePt, gameDay: today, gameCount: count + 1, lastGameAt: now, gameSeq: s.gameSeq + 1 },
    gained: RULES.gamePt,
  };
}

// 結果画面の「動画で2倍」：ポイントがもらえたゲーム1回につき1回だけ、もう1回分
export function doubleGame(prev, today) {
  const s = touch(prev, today);
  if (s.gameSeq <= s.doubledSeq) return { state: s, gained: 0 };
  return { state: { ...s, points: s.points + RULES.gamePt, doubledSeq: s.gameSeq }, gained: RULES.gamePt };
}

export const videosLeft = (s, today) => RULES.videoPerDay - (s.videoDay === today ? s.videoCount : 0);

export function addVideo(prev, today) {
  const s = touch(prev, today);
  if (videosLeft(s, today) <= 0) return { state: s, gained: 0 };
  const videoCount = (s.videoDay === today ? s.videoCount : 0) + 1;
  return { state: { ...s, videoDay: today, videoCount, points: s.points + RULES.videoPt }, gained: RULES.videoPt };
}

// 交換の申し込み。ポイントは申し込んだ時点で引く（メールを開き直しても二重には引かない）
export function requestExchange(prev, yen, id, today) {
  const s = touch(prev, today);
  const pt = yen * RULES.ptPerYen;
  if (!RULES.exchangeYen.includes(yen) || pt < RULES.minExchangePt || s.points < pt) return { state: s, request: null };
  const request = { id, yen, pt, date: today };
  const requests = [request, ...s.requests].slice(0, RULES.keepRequests);
  return { state: { ...s, points: s.points - pt, requests }, request };
}

// メールアプリが開けなかったときだけ使う。申し込みを消してポイントを返す
export function cancelRequest(prev, id) {
  const r = prev.requests.find((x) => x.id === id);
  if (!r) return prev;
  return { ...prev, points: prev.points + r.pt, requests: prev.requests.filter((x) => x.id !== id) };
}
