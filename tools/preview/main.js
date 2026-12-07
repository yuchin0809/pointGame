// アプリ（App.js）をそのままブラウザに出す
// ?gameonly を付けると、アプリのゲーム画面と同じ大きさ（390×631）でゲームだけを出す（デザインに貼る画像を撮る用）
import { createRoot } from 'react-dom/client';
import App from '../../App.js';
import Game from '../../src/game/Game.js';

const root = document.getElementById('root');
if (location.search.includes('gameonly')) {
  Object.assign(root.style, { width: '390px', height: '631px', margin: '0', borderRadius: '0', boxShadow: 'none' });
  createRoot(root).render(<Game onFinish={() => {}} />);
} else {
  createRoot(root).render(<App />);
}
