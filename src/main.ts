import './style.css';
import { Game } from './game/game';
import { setupCreator } from './game/creator';
import { loadSave } from './game/persistence';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
try {
  const game = new Game(canvas);
  // Giriş ekranı: seçimler canlı önizlemeye yansır, "OYUNA BAŞLA" ile oyun başlar.
  const saved = loadSave();
  const notice = document.getElementById('startNotice')!;
  const lockName = 'sls.game.v1';
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(lockName) : null;
  const initial = setupCreator(a => game.setAppearance(a), async appearance => {
    const button = document.getElementById('startGame') as HTMLButtonElement;
    if (button.disabled) return;
    button.disabled = true;
    notice.textContent = 'Kayıt açılıyor…';

    const start = () => {
      // The other tab may have saved progress while the creator was open.
      const latest = loadSave();
      const selected = { ...latest?.appearance };
      for (const key of Object.keys(appearance) as (keyof typeof appearance)[]) {
        if (!latest || appearance[key] !== saved?.appearance[key]) {
          Object.assign(selected, { [key]: appearance[key] });
        }
      }
      game.start({ ...appearance, ...selected }, latest);
    };

    const play = async () => {
      start();
      await new Promise<void>(resolve => {
        addEventListener('pagehide', () => resolve(), { once: true });
        if (channel) channel.onmessage = event => {
          if (event.data !== 'resume' || !document.hidden) return;
          if (game.saveBeforeTransfer()) location.reload();
        };
      });
      channel?.close();
    };

    try {
      if (!navigator.locks) { start(); return; }
      await navigator.locks.request(lockName, { ifAvailable: true }, async lock => {
        if (lock) { await play(); return; }
        notice.textContent = 'Diğer sekmedeki kayıt bekleniyor…';
        channel?.postMessage('resume');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          await navigator.locks.request(lockName, { signal: controller.signal }, async () => {
            clearTimeout(timer);
            await play();
          });
        } finally {
          clearTimeout(timer);
        }
      });
    } catch (error) {
      notice.textContent = error instanceof DOMException && error.name === 'AbortError'
        ? 'Oyun başka bir sekmede açık. O sekmeyi kapatıp burada tekrar dene.'
        : 'Kayıt açılamadı. Sayfayı yenileyip tekrar dene.';
      button.disabled = false;
    }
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
