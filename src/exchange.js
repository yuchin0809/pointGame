// 交換の申し込みはメールで受け取る。送信元のアドレスに、ゆうたがAmazonギフトカードを送る
// 本物かどうかは、サーバーの管理画面（/admin）に同じ申し込み番号があるかで確かめる（表にない番号はニセモノ）

// 交換の受付用（アプリ専用のアドレス）。空にすると交換ボタンが押せなくなる
export const EXCHANGE_EMAIL = 'pointgame@muse.ai';

export const TRADEMARK = 'Amazon、Amazon.co.jpおよびそれらのロゴはAmazon.com, Inc.またはその関連会社の商標です。';

// 申し込み番号・ユーザーID用。見分けがつけばいいので暗号的な強さはいらない
export const newId = () => Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');

export function mailUrl(r, uid, to = EXCHANGE_EMAIL) {
  const subject = `PointGame 交換申し込み ${r.id}`;
  const body = [
    'PointGame 交換申し込み',
    `申し込み番号: ${r.id}`,
    `交換先: Amazonギフトカード ${r.yen}円分`,
    `使ったポイント: ${r.pt}pt`,
    `ユーザーID: ${uid}`,
    `申し込み日: ${r.date}`,
    '',
    'このメールを送ったアドレスに、ギフトを送ります。上の内容は書きかえないでね。',
  ].join('\n');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
