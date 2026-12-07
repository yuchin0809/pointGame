// 交換の申し込みはメールで受け取る（サーバーなし・0円）。送信元のアドレスに、ゆうたがAmazonギフトカードを送る
// shortcut: 申し込みの中身はスマホの申告を信じるだけ。利用者が増えて手作業で確認しきれなくなったら、サーバーで受け付ける形に変える

// アプリ専用に作ったメールアドレスを入れる（個人のアドレスは入れない）。空のあいだは交換ボタンが押せない
export const EXCHANGE_EMAIL = '';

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
