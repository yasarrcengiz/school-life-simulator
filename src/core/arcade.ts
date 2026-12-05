import { seededRandom } from '../world/layout';

export const ARCADE = {
  football: { title: 'Futbol penaltıları', guide: 'Köşe seç. Güç göstergesinin yeşil bölümünde şut çek.', target: 3, total: 5 },
  hoops: { title: 'Açık saha basketbolu', guide: 'Gösterge yeşil bölgeye geldiğinde şut çek.', target: 3, total: 5 },
  bowling: { title: 'Bowling', guide: 'Kulvarı seç ve topu yeşil bölgede yuvarla. Her sette iki hakkın var.', target: 18, total: 30 },
  run: { title: 'Koşu yarışı', guide: 'Sol ve sağ adım tuşlarına sırayla bas. Rakibinden önce çizgiye ulaş.', target: 1, total: 1 },
  obstacle: { title: 'Engel parkuru', guide: 'Adım tuşlarını sırala. Engele yaklaşınca zıpla.', target: 1, total: 1 },
  jump: { title: 'Zıplama parkuru', guide: 'Hızlan ve sarı bölgelere geldiğinde zıplayıp boşlukları geç.', target: 1, total: 1 },
  hide: { title: 'Saklambaç', guide: 'Arkadaşının nerede saklandığını ipuçlarına bakarak bul.', target: 3, total: 4 },
  tag: { title: 'Yakalamaca', guide: 'Oklarla ilerle ve 16 hamlede arkadaşını yakala.', target: 1, total: 1 },
  tennis: { title: 'Masa tenisi', guide: 'Raketi sağa sola hareket ettir. Topu karşıla ve önce üç sayı al.', target: 3, total: 3 },
  relay: { title: 'Takım bayrak yarışı', guide: 'Takım arkadaşın ilk etabı koşuyor. Bayrağı alınca adımlarına devam et.', target: 1, total: 1 }
} as const;
export type ArcadeId = keyof typeof ARCADE;
export const ARCADE_IDS = Object.keys(ARCADE) as ArcadeId[];
export type ArcadeRecords = Partial<Record<ArcadeId, number>>;
export const TOURNAMENT_EVENTS = ['football', 'run', 'tennis', 'bowling', 'relay'] as const;

export function meter(time: number): number {
  const phase = (Math.max(0, time) * 1.13) % 2;
  return phase < 1 ? phase : 2 - phase;
}

const PIN_SETUP = [[0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-3, 3], [-1, 3], [1, 3], [3, 3]] as const;
export function knockPins(standing: readonly number[], lane: number, power: number): number[] {
  const spread = 0.6 + power * 2.6;
  return standing.filter(id => {
    const [x, row] = PIN_SETUP[id];
    return Math.abs(x - lane * 2.15) > spread - row * (1 - power) * 0.45;
  });
}

export class ShotGame {
  turn = 0;
  points = 0;
  aim = 0;
  frame = 0;
  roll = 0;
  pins = Array.from({ length: 10 }, (_, i) => i);
  private random: () => number;
  goalie = 0;
  last = '';

  constructor(readonly id: 'football' | 'hoops' | 'bowling', seed: number) {
    this.random = seededRandom(seed);
    this.goalie = Math.floor(this.random() * 3) - 1;
  }

  get finished(): boolean { return this.id === 'bowling' ? this.frame >= 3 : this.turn >= 5; }

  shoot(value: number): void {
    if (this.finished) return;
    const quality = Math.max(0, 1 - Math.abs(value - 0.68) * 3.1);
    this.turn++;
    if (this.id === 'bowling') {
      const left = knockPins(this.pins, this.aim, quality);
      const knocked = this.pins.length - left.length;
      this.points += knocked;
      this.last = `${knocked} kuka devrildi.`;
      this.pins = left;
      this.roll++;
      if (this.roll >= 2 || !left.length) {
        this.frame++; this.roll = 0;
        if (!this.finished) this.pins = Array.from({ length: 10 }, (_, i) => i);
      }
      return;
    }
    const scored = this.id === 'hoops' ? quality >= 0.56 : quality >= (this.aim === this.goalie ? 0.91 : 0.49);
    this.points += Number(scored);
    this.last = scored ? (this.id === 'hoops' ? 'Basket!' : 'Gol!') : 'Bu atış kaçtı.';
    this.goalie = Math.floor(this.random() * 3) - 1;
  }
}

const HURDLES = [20, 42, 64, 82];
export class RunningGame {
  distance = 0;
  rival = 0;
  time = 0;
  energy = 0;
  jump = 0;
  missed = 0;
  crossed = 0;
  private hurdle = 0;
  private previous: 'left' | 'right' | null = null;
  private delay = 0;

  constructor(readonly id: 'run' | 'obstacle' | 'jump' | 'relay') {
    if (id === 'relay') { this.distance = 27; this.rival = 23; }
  }

  get finished(): boolean { return this.distance >= 100 || this.rival >= 100 || this.time >= 45; }
  get result(): number { return Number(this.distance >= 100 && this.distance >= this.rival && this.missed < 3); }

  step(side: 'left' | 'right'): void {
    if (this.finished || this.previous === side) return;
    this.previous = side;
    this.energy = Math.min(11, this.energy + 1.75);
  }

  leap(): void { if (!this.finished && this.jump === 0) this.jump = this.id === 'jump' ? 0.95 : 0.77; }

  update(dt: number): void {
    if (this.finished) return;
    this.time += dt;
    this.jump = Math.max(0, this.jump - dt);
    this.rival = Math.min(100, this.rival + dt * (this.id === 'run' ? 5.4 : 4.0));
    this.energy = Math.max(0, this.energy - dt * 2.8);
    this.delay = Math.max(0, this.delay - dt);
    const previous = this.distance;
    this.distance = Math.min(100, this.distance + dt * (this.delay ? 0.7 : this.energy));
    if ((this.id === 'obstacle' || this.id === 'jump') && previous < HURDLES[this.hurdle] && this.distance >= HURDLES[this.hurdle]) {
      this.hurdle++;
      if (this.jump > 0) this.crossed++;
      else { this.missed++; this.delay = this.id === 'jump' ? 1.4 : 1; }
    }
  }

  get markers(): readonly number[] { return this.id === 'obstacle' || this.id === 'jump' ? HURDLES : []; }
}

export class HideGame {
  readonly spots = ['Çiçeklik', 'Kaydırak', 'Sandalye', 'Ağaç', 'Çardak', 'Köprü', 'Kum havuzu', 'Bank', 'Çit'];
  round = 0;
  points = 0;
  hidden = 0;
  misses = new Set<number>();
  last = '';
  private random: () => number;

  constructor(seed: number) {
    this.random = seededRandom(seed);
    this.hidden = Math.floor(this.random() * this.spots.length);
  }

  get finished(): boolean { return this.round >= 4; }
  get clue(): string {
    const row = ['üst', 'orta', 'alt'][Math.floor(this.hidden / 3)];
    const column = ['solda', 'ortada', 'sağda'][this.hidden % 3];
    return this.misses.size ? `İpucu: ${row} sırada, ${column}.` : `İpucu: ${row} sırada.`;
  }

  guess(index: number): void {
    if (this.finished || this.misses.has(index) || index < 0 || index >= this.spots.length) return;
    if (index === this.hidden) { this.points++; this.last = 'Buldun!'; }
    else {
      this.misses.add(index);
      if (this.misses.size < 2) { this.last = 'Burada değil, ipucuna tekrar bak.'; return; }
      this.last = `Arkadaşın ${this.spots[this.hidden].toLocaleLowerCase('tr-TR')} tarafındaymış.`;
    }
    this.round++; this.misses.clear();
    this.hidden = Math.floor(this.random() * this.spots.length);
  }
}

const directionMoves = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
export type Direction = keyof typeof directionMoves;
export class TagGame {
  player = [0, 4];
  rival = [3, 1];
  turns = 0;
  caught = false;
  private random: () => number;

  constructor(seed: number) { this.random = seededRandom(seed); }
  get finished(): boolean { return this.caught || this.turns >= 16; }

  move(dir: Direction): void {
    if (this.finished) return;
    const [dx, dy] = directionMoves[dir];
    const next = [this.player[0] + dx, this.player[1] + dy];
    if (next.some(n => n < 0 || n > 4)) return;
    this.player = next;
    this.turns++;
    if (this.player[0] === this.rival[0] && this.player[1] === this.rival[1]) { this.caught = true; return; }
    if (this.turns % 3 !== 0) return;
    const valid = Object.values(directionMoves).map(([x, y]) => [this.rival[0] + x, this.rival[1] + y])
      .filter(cell => cell.every(n => n >= 0 && n <= 4) && cell.some((n, i) => n !== this.player[i]));
    this.rival = valid[Math.floor(this.random() * valid.length)] ?? this.rival;
  }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export class TennisGame {
  x = 0.5; y = 0.5; vx = 0.31; vy = 0.55;
  player = 0.5; opponent = 0.5;
  score = 0; against = 0; time = 0;

  get finished(): boolean { return this.score >= 3 || this.against >= 3 || this.time >= 70; }
  move(dir: number): void { this.player = clamp01(this.player + dir * 0.14); }

  update(dt: number): void {
    if (this.finished) return;
    this.time += dt;
    const previousY = this.y;
    const maxStep = dt * 0.32;
    this.opponent = clamp01(this.opponent + Math.max(-maxStep, Math.min(maxStep, this.x - this.opponent)));
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.x <= 0 || this.x >= 1) { this.vx *= -1; this.x = clamp01(this.x); }
    if (this.vy > 0 && previousY <= 0.92 && this.y > 0.92 && Math.abs(this.x - this.player) < 0.16) {
      this.vy = -Math.min(0.95, this.vy + 0.07);
      this.vx = (this.x - this.player) * 3.8 + (this.vx > 0 ? 0.08 : -0.08);
    }
    if (this.vy < 0 && previousY >= 0.08 && this.y < 0.08 && Math.abs(this.x - this.opponent) < 0.115) {
      this.vy *= -1;
      this.vx = Math.abs(this.vx) * (this.time % 2 > 1 ? -1 : 1);
    }
    if (this.y < 0 || this.y > 1) {
      this.score += Number(this.y < 0);
      this.against += Number(this.y > 1);
      this.x = this.y = 0.5;
      this.vx = (this.score + this.against) % 2 ? -0.41 : 0.41;
      this.vy = 0.55;
    }
  }
}

export function tournamentWins(records: ArcadeRecords): number {
  return TOURNAMENT_EVENTS.filter(id => (records[id] ?? 0) >= ARCADE[id].target).length;
}
