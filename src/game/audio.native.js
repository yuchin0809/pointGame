// iPhone の音。expo-audio（ゆうたが入れてくれた音の部品）を使う。中身は audio.expo.js
// ・iPhone のマナーモード（消音）のときは鳴らない
// ・もし音のせいでアプリが動かなくなったら、下の行を
//     export const createBackend = () => null;
//   に変えると「音なし」にもどせる（ゲームは音なしでもふつうに動く）
export { createBackend } from './audio.expo.js';
