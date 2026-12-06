import './style.css';
import { Game } from './game/game';
import { setupCreator } from './game/creator';
import { loadSave } from './game/persistence';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
try {
  const game = new Game(canvas);
  // Giriş ekranı: seçimler canlı önizlemeye yansır, "OYUNA BAŞLA" ile oyun başlar.
  const saved = loadSave();
  const initial = setupCreator(a => game.setAppearance(a), async appearance => {
    const start = () => {
      if (!game.saveSession.current()) { location.reload(); return false; }
      game.start(appearance, saved);
      return true;
    };
    if (!navigator.locks) { start(); return; }
    await navigator.locks.request('sls.game.v1', { ifAvailable: true }, async lock => {
      if (!lock) {
        const notice = document.querySelector('#creatorCard p');
        if (notice) {
          notice.setAttribute('role', 'status');
          notice.textContent = 'Oyun başka bir sekmede açık. Orada devam et veya o sekmeyi kapatıp burada tekrar dene.';
        }
        return;
      }
      if (!start()) return;
      await new Promise<void>(resolve => addEventListener('pagehide', () => resolve(), { once: true }));
    });
  }, saved ?? undefined);
  addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  game.setAppearance(initial);
  // Yalnızca ?debug ile: otomatik tarayıcı testleri için oyun nesnesine erişim.
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __game: Game }).__game = game;
  document.getElementById('loading')?.remove();
} catch (err) {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Oyun başlatılamadı: tarayıcın WebGL desteklemiyor olabilir.';
}
