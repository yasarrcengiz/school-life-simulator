import { ARCADE, HideGame, RunningGame, ShotGame, TagGame, TennisGame, meter } from '../core/arcade';
import type { ArcadeId, Direction } from '../core/arcade';
import { uiButton, uiText } from './worldUi';

type Tick = (dt: number) => void;
type Action = { key: string; name: string; run: () => void };

export class ArcadeUi {
  private panel = document.querySelector<HTMLDialogElement>('#arcadeDialog')!;
  private title = document.querySelector<HTMLElement>('#arcadeTitle')!;
  private body = document.querySelector<HTMLElement>('#arcadeBody')!;
  private tick?: Tick;
  private keys: Action[] = [];

  constructor() {
    document.querySelector('#arcadeClose')!.addEventListener('click', () => this.panel.close());
    this.panel.addEventListener('close', () => { if (!this.panel.open) { this.tick = undefined; this.keys = []; } });
    this.panel.addEventListener('keydown', e => {
      if (e.repeat || (e.code === 'Space' && e.target instanceof HTMLButtonElement)) return;
      const action = this.keys.find(item => item.key === e.code);
      if (action) { e.preventDefault(); action.run(); }
    });
  }

  get isOpen(): boolean { return this.panel.open; }
  update(dt: number): void { if (this.panel.open) this.tick?.(dt); }

  open(id: ArcadeId, seed: number, complete: (result: number) => string, back?: () => void): void {
    this.title.textContent = ARCADE[id].title;
    const guide = uiText('p', ARCADE[id].guide);
    const status = uiText('p', '');
    const board = document.createElement('div'); board.className = 'activity-board';
    const controls = document.createElement('div'); controls.className = 'activity-actions';
    this.body.replaceChildren(guide, board, status, controls);
    this.tick = undefined;
    this.keys = [];
    if (!this.panel.open) this.panel.showModal();
    let finished = false;
    const finish = (result: number) => {
      if (finished || !this.panel.open) return;
      finished = true;
      this.tick = undefined;
      this.keys = [];
      status.textContent = complete(result);
      status.setAttribute('role', 'status');
      const retry = uiButton('Yeniden oyna', () => this.open(id, seed + 1, complete, back));
      controls.replaceChildren(retry);
      if (back) controls.append(uiButton('Turnuva puan tablosuna dön', () => { this.panel.close(); back(); }));
      retry.focus();
    };
    const setActions = (actions: Action[]) => {
      this.keys = actions;
      controls.replaceChildren(...actions.map(item => uiButton(item.name, item.run)));
    };
    if (id === 'football' || id === 'hoops' || id === 'bowling') {
      this.shots(id, seed, board, status, setActions, finish);
    } else if (id === 'run' || id === 'obstacle' || id === 'jump' || id === 'relay') {
      this.running(id, board, status, setActions, finish);
    } else if (id === 'hide') {
      this.hide(seed, board, status, finish);
    } else if (id === 'tag') {
      this.tag(seed, board, status, setActions, finish);
    } else {
      this.tennis(board, status, setActions, finish);
    }
    const firstButton = controls.querySelector('button') ?? board.querySelector('button');
    firstButton?.focus();
  }

  private shots(id: 'football' | 'hoops' | 'bowling', seed: number, board: HTMLElement, status: HTMLElement,
    set: (actions: Action[]) => void, finish: (score: number) => void): void {
    const game = new ShotGame(id, seed);
    const label = uiText('p', '');
    const field = document.createElement('div'); field.className = 'shot-field ' + id;
    const lines = Array.from({ length: 3 }, () => uiText('span', ''));
    field.append(...lines);
    const gauge = document.createElement('div'); gauge.className = 'arcade-meter'; gauge.setAttribute('aria-hidden', 'true');
    const marker = document.createElement('i'); gauge.append(marker);
    board.append(label, field, gauge);
    let time = 0;
    const draw = () => {
      label.textContent = id === 'bowling' ? `Set ${Math.min(3, game.frame + 1)} / 3 · ${game.points} kuka`
        : `Atış ${Math.min(5, game.turn + 1)} / 5 · ${game.points} sayı`;
      for (let i = 0; i < lines.length; i++) {
        const lane = i - 1;
        lines[i].textContent = id === 'bowling' ? (lane === 0 ? '🎳 ' + game.pins.length : '') :
          id === 'football' ? (lane === game.goalie ? '🧤' : '🥅') : (lane === 0 ? '🏀' : '');
        lines[i].classList.toggle('aimed', lane === game.aim);
      }
    };
    const aim = (x: number) => { game.aim = x; draw(); };
    const fire = () => {
      game.shoot(meter(time));
      time = 0;
      status.textContent = game.last;
      draw();
      if (game.finished) finish(game.points);
    };
    const aimActions = id === 'hoops' ? [] : [
      { key: 'ArrowLeft', name: 'Sol', run: () => aim(-1) }, { key: 'KeyC', name: 'Orta', run: () => aim(0) },
      { key: 'ArrowRight', name: 'Sağ', run: () => aim(1) }
    ];
    set([...aimActions, { key: 'KeyE', name: id === 'bowling' ? 'Topu yuvarla' : 'Şut çek', run: fire }]);
    this.tick = dt => { time += dt; marker.style.left = (meter(time) * 100) + '%'; };
    draw();
  }

  private running(id: 'run' | 'obstacle' | 'jump' | 'relay', board: HTMLElement, status: HTMLElement,
    set: (actions: Action[]) => void, finish: (score: number) => void): void {
    const game = new RunningGame(id);
    const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 135;
    canvas.setAttribute('aria-label', 'Oyuncu ve rakibin koşu kulvarları');
    const c = canvas.getContext('2d')!;
    board.append(canvas);
    const draw = () => {
      c.fillStyle = '#a76052'; c.fillRect(0, 0, 480, 135);
      c.fillStyle = '#ebc5a9'; c.fillRect(8, 66, 465, 3); c.fillRect(460, 0, 4, 135);
      c.fillStyle = '#ffda72'; for (const marker of game.markers) c.fillRect(marker * 4.35 + 18, 32, 8, 22);
      c.fillStyle = '#a9e8ec'; c.fillRect(game.distance * 4.35 + 10, game.jump > 0 ? 14 : 36, 18, 17);
      c.fillStyle = '#eeb985'; c.fillRect(game.rival * 4.35 + 10, 92, 18, 17);
      const report = `Sen ${Math.floor(game.distance)} m · Rakip ${Math.floor(game.rival)} m` +
        (game.markers.length ? ` · ${game.crossed} engel geçildi` : '');
      if (status.textContent !== report) status.textContent = report;
    };
    let running = false;
    const step = (side: 'left' | 'right') => { running = true; game.step(side); };
    set([{ key: 'ArrowLeft', name: 'Sol adım', run: () => step('left') }, { key: 'ArrowRight', name: 'Sağ adım', run: () => step('right') },
      ...(game.markers.length ? [{ key: 'KeyE', name: 'Zıpla', run: () => game.leap() }] : [])]);
    this.tick = dt => { if (!running) return; game.update(dt); draw(); if (game.finished) finish(game.result); };
    draw();
  }

  private hide(seed: number, board: HTMLElement, status: HTMLElement, finish: (score: number) => void): void {
    const game = new HideGame(seed);
    const clue = uiText('p', ''); clue.setAttribute('role', 'status');
    const grid = document.createElement('div'); grid.className = 'hide-grid';
    const cells = game.spots.map((name, i) => uiButton(name, () => {
      game.guess(i);
      status.textContent = game.last;
      draw();
      if (game.finished) finish(game.points);
    }));
    const draw = () => {
      clue.textContent = game.finished ? `${game.points} arkadaş bulundu.` : `Tur ${game.round + 1}/4 · ${game.clue}`;
      cells.forEach((cell, i) => { cell.disabled = game.finished || game.misses.has(i); });
    };
    grid.append(...cells); board.append(clue, grid); draw();
  }

  private tag(seed: number, board: HTMLElement, status: HTMLElement,
    set: (actions: Action[]) => void, finish: (score: number) => void): void {
    const game = new TagGame(seed);
    const grid = document.createElement('div'); grid.className = 'tag-grid'; grid.setAttribute('aria-hidden', 'true');
    const cells = Array.from({ length: 25 }, () => uiText('span', '')); grid.append(...cells); board.append(grid);
    const draw = () => {
      cells.forEach((cell, i) => {
        const player = game.player[0] + game.player[1] * 5 === i;
        const rival = game.rival[0] + game.rival[1] * 5 === i;
        cell.textContent = player ? '🙂' : rival ? '🏃' : '';
      });
      status.textContent = `Hamle ${game.turns}/16 · Sen ${game.player[1] + 1}. sıra ${game.player[0] + 1}. sütun · Arkadaşın ${game.rival[1] + 1}. sıra ${game.rival[0] + 1}. sütun`;
    };
    const move = (dir: Direction) => () => { game.move(dir); draw(); if (game.finished) finish(Number(game.caught)); };
    set([{ key: 'ArrowLeft', name: '← Sol', run: move('left') }, { key: 'ArrowUp', name: '↑ Yukarı', run: move('up') },
      { key: 'ArrowDown', name: '↓ Aşağı', run: move('down') }, { key: 'ArrowRight', name: '→ Sağ', run: move('right') }]);
    draw();
  }

  private tennis(board: HTMLElement, status: HTMLElement, set: (actions: Action[]) => void, finish: (score: number) => void): void {
    const game = new TennisGame();
    const canvas = document.createElement('canvas'); canvas.width = 420; canvas.height = 220;
    canvas.setAttribute('aria-label', 'Masa tenisi alanı');
    const c = canvas.getContext('2d')!; board.append(canvas);
    let started = false;
    const move = (dir: number) => { started = true; game.move(dir); };
    set([{ key: 'ArrowLeft', name: '← Raket sola', run: () => move(-1) }, { key: 'ArrowRight', name: 'Raket sağa →', run: () => move(1) }]);
    const draw = () => {
      c.fillStyle = '#256967'; c.fillRect(0, 0, 420, 220);
      c.fillStyle = '#cde9db'; c.fillRect(0, 108, 420, 4);
      c.fillStyle = '#ffc96d'; c.fillRect(game.player * 420 - 56, 203, 112, 8);
      c.fillStyle = '#e2838d'; c.fillRect(game.opponent * 420 - 43, 9, 86, 8);
      c.fillStyle = '#fff4d6'; c.beginPath(); c.arc(game.x * 420, game.y * 220, 6, 0, Math.PI * 2); c.fill();
      const report = `Sen ${game.score} · Rakip ${game.against}`;
      if (status.textContent !== report) status.textContent = report;
    };
    this.tick = dt => { if (!started) return; game.update(dt); draw(); if (game.finished) finish(game.score); };
    draw();
  }
}
