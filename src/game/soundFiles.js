// 音のファイルの一覧（assets/game/sound/ の中。src/game/tools/make_sounds.py で作った音）
// ※ このファイルを読みこむのは、音を鳴らす部分（audio.web.js・audio.expo.js）だけ。
//   iPhone で音の部品（expo-audio）がまだないあいだは読みこまれないので、アプリが重くならない
import pop from '../../assets/game/sound/pop.wav';
import coin from '../../assets/game/sound/coin.wav';
import item from '../../assets/game/sound/item.wav';
import buy from '../../assets/game/sound/buy.wav';
import hit from '../../assets/game/sound/hit.wav';
import beam from '../../assets/game/sound/beam.wav';
import warn from '../../assets/game/sound/warn.wav';
import combo from '../../assets/game/sound/combo.wav';
import rush from '../../assets/game/sound/rush.wav';
import superRush from '../../assets/game/sound/super.wav';
import gold from '../../assets/game/sound/gold.wav';
import rage from '../../assets/game/sound/rage.wav';
import tick from '../../assets/game/sound/tick.wav';
import finish from '../../assets/game/sound/finish.wav';
import boss from '../../assets/game/sound/boss.wav';
import death from '../../assets/game/sound/death.wav';
import revive from '../../assets/game/sound/revive.wav';
import jingleClear from '../../assets/game/sound/jingle_clear.wav';
import jingleOver from '../../assets/game/sound/jingle_over.wav';
import bgmStage from '../../assets/game/sound/bgm_stage.wav';
import bgmBoss from '../../assets/game/sound/bgm_boss.wav';

// 効果音（1回だけ鳴らす）
export const SFX_FILES = {
  pop, coin, item, buy, hit, beam, warn, combo, rush, super: superRush, gold, rage, tick, finish, boss, death, revive,
  jingle_clear: jingleClear, jingle_over: jingleOver,
};
// BGM（くりかえし鳴らす）
export const BGM_FILES = { stage: bgmStage, boss: bgmBoss };
