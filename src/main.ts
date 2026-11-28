import './style.css';
import { Game } from './game/game';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
try {
  const game = new Game(canvas);
  // Yalnızca ?debug ile: otomatik tarayıcı testleri için oyun nesnesine erişim.
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __game: Game }).__game = game;
  document.getElementById('loading')?.remove();
} catch (err) {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Oyun başlatılamadı: tarayıcın WebGL desteklemiyor olabilir.';
}
