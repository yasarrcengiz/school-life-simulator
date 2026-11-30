import './style.css';
import { Game } from './game/game';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const creator = document.getElementById('creator')!;
document.getElementById('startGame')?.addEventListener('click', () => {
  const value = (id:string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value;
  const config = {
    name: value('playerName').trim() || 'Öğrenci', gender: value('playerGender'),
    shirt: Number.parseInt(value('shirtColor'),16), pants: Number.parseInt(value('pantsColor'),16),
    hair: Number.parseInt(value('hairColor'),16), accessory: value('accessory')
  };
  creator.classList.add('hidden');
  try {
    const game = new Game(canvas, config);
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __game: Game }).__game = game;
    document.getElementById('loading')?.remove();
  } catch (err) {
    console.error(err);
    const l = document.getElementById('loading');
    if (l) l.textContent = 'Oyun başlatılamadı: tarayıcın WebGL desteklemiyor olabilir.';
  }
});
