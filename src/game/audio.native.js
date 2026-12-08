// iPhone の音。いまは「音なし」（何も鳴らさない）
//
// 音を出すには、音の部品 expo-audio が必要。package.json はゆうたの担当なので、ゆうたに入れてもらう（仕様書2章）：
//   npx expo install expo-audio
// 入ったら、下の1行を消して、その下の1行の // を消すだけで音が出る（中身は audio.expo.js に書いてある）
export const createBackend = () => null;
// export { createBackend } from './audio.expo.js';
