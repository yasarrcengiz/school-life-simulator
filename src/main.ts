import './style.css';
import { Game } from './game/game';
import { setupCreator } from './game/creator';
import { loadSave } from './game/persistence';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
try {
  const game = new Game(canvas);
  // Giriş ekranı: seçimler canlı önizlemeye yansır, "OYUNA BAŞLA" ile oyun başlar.
  const saved = loadSave();
  const initial = setupCreator(a => game.setAppearance(a), a => game.start(a, saved), saved ?? undefined);
  game.setAppearance(initial);
  // Yalnızca ?debug ile: otomatik tarayıcı testleri için oyun nesnesine erişim.
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __game: Game }).__game = game;
  document.getElementById('loading')?.remove();
} catch (err) {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Oyun başlatılamadı: tarayıcın WebGL desteklemiyor olabilir.';
}
