import { BUS_STOPS, DISTRICTS, OUTDOOR } from '../world/district';
import { BENCHES, BUILDINGS, RACE, SIDEWALK_OUTER, WALKWAYS, SCHOOL_CROSSING_Z, TREES, TOWN_BOUND } from '../world/layout';

export interface MapInfo { x: number; z: number; dirX: number; dirZ: number; indoors: boolean; place: string }

const EXT = TOWN_BOUND + 3;

/** Tam ekran şehir haritası (M): yollar, binalar, pist ve oyuncunun konumu/yönü. */
export class MapUi {
  private panel = document.getElementById('mapPanel')!;
  private canvas = document.getElementById('mapCanvas') as HTMLCanvasElement;
  private where = document.getElementById('mapWhere')!;
  private ctx = this.canvas.getContext('2d')!;
  private base: HTMLCanvasElement;
  private mini = document.getElementById('miniMap') as HTMLCanvasElement;
  private miniContext = this.mini.getContext('2d')!;
  private miniButton = document.getElementById('minimapButton')!;
  private miniPlace = document.getElementById('miniPlace')!;
  private lastMini = -Infinity;

  setMinimap(visible: boolean): void { this.miniButton.hidden = !visible; }

  constructor() {
    document.getElementById('mapClose')?.addEventListener('click', () => this.close());
    this.base = document.createElement('canvas');
    this.base.width = this.canvas.width; this.base.height = this.canvas.height;
    this.paintBase();
  }

  get isOpen(): boolean { return !this.panel.classList.contains('hidden'); }
  open(): void { this.panel.classList.remove('hidden'); }
  close(): void { this.panel.classList.add('hidden'); }
  toggle(): void { this.isOpen ? this.close() : this.open(); }

  private s(): number { return this.canvas.width / (EXT * 2); }
  private X(x: number): number { return (x + EXT) * this.s(); }
  private Y(z: number): number { return (z + EXT) * this.s(); }

  private paintBase(): void {
    const c = this.base.getContext('2d')!, k = this.s();
    const rect = (x1: number, z1: number, x2: number, z2: number, col: string) => { c.fillStyle = col; c.fillRect(this.X(x1), this.Y(z1), (x2 - x1) * k, (z2 - z1) * k); };
    rect(-EXT, -EXT, EXT, EXT, '#6aa150');
    // Pist
    const o = RACE.outer, i = RACE.inner;
    rect(o.minX, o.minZ, o.maxX, o.maxZ, '#8b6b3f'); rect(i.minX, i.minZ, i.maxX, i.maxZ, '#5d9448');
    // Kaldırım + yol
    const R = 6.5, SW = SIDEWALK_OUTER;
    rect(-SW, -EXT, SW, EXT, '#c9c9bc'); rect(-EXT, -SW, EXT, SW, '#c9c9bc');
    rect(-R, -EXT, R, EXT, '#4a5461'); rect(-EXT, -R, EXT, R, '#4a5461');
    c.fillStyle = '#e8dca0'; for (let v = -EXT; v < EXT; v += 8) { c.fillRect(this.X(-0.2), this.Y(v), 0.4 * k, 4 * k); c.fillRect(this.X(v), this.Y(-0.2), 4 * k, 0.4 * k); }
    // Okul geçidi
    c.fillStyle = '#fff'; for (let x = -5.5; x <= 5.5; x += 1.1) c.fillRect(this.X(x - 0.28), this.Y(SCHOOL_CROSSING_Z - 1.2), 0.56 * k, 2.4 * k);
    // Ağaçlar, banklar
    c.fillStyle = '#2f7a3a'; for (const t of TREES) { c.beginPath(); c.arc(this.X(t.x), this.Y(t.z), 1.3 * k, 0, 7); c.fill(); }
    c.fillStyle = '#6b4a2b'; for (const b of BENCHES) c.fillRect(this.X(b.x - 1.2), this.Y(b.z - 0.4), 2.4 * k, 0.8 * k);
    for (const zone of Object.values(OUTDOOR)) {
      rect(zone.x - zone.w / 2, zone.z - zone.d / 2, zone.x + zone.w / 2, zone.z + zone.d / 2, '#' + zone.color.toString(16));
      c.fillStyle = '#143047'; c.textAlign = 'center'; c.font = `bold ${Math.round(3.3 * k)}px Arial`;
      c.fillText(zone.name, this.X(zone.x), this.Y(zone.z));
    }
    for (const stop of BUS_STOPS) rect(stop.x - 0.8, stop.z - 0.8, stop.x + 0.8, stop.z + 0.8, '#fec75d');
    for (const p of WALKWAYS) {
      rect(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, '#ded4bb');
    }
    // Binalar
    const colors: Record<string, string> = { school: '#4b8cc4', market: '#c9733c', home: '#b5534a', sports: '#5f7fa6', club: '#526e55' };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const b of BUILDINGS) {
      const district = DISTRICTS.find(item => item.id === b.id);
      if (b.id === 'hideout') continue;
      rect(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, colors[b.id] ?? '#' + district!.accent.toString(16));
      c.strokeStyle = '#1b2736'; c.lineWidth = 2; c.strokeRect(this.X(b.x - b.w / 2), this.Y(b.z - b.d / 2), b.w * k, b.d * k);
      const x = b.side ? b.x + b.door * b.w / 2 : b.x;
      const z = b.side ? b.z : b.z + b.door * b.d / 2;
      const dx = b.side ? 0.4 : 0.9, dz = b.side ? 0.9 : 0.4;
      rect(x - dx, z - dz, x + dx, z + dz, '#ffd36a');
      c.fillStyle = '#fff'; c.font = `bold ${Math.round(3.3 * k)}px Arial`;
      const lines = b.label.split(' ');
      lines.forEach((line, index) => {
        const center = b.z + (index - (lines.length - 1) / 2) * 3.2;
        const width = Math.max(b.w - 1, 16) * k;
        if (c.measureText(line).width > (b.w - 1) * k) {
          c.strokeStyle = '#10233b';
          c.lineWidth = 3;
          c.strokeText(line, this.X(b.x), this.Y(center), width);
        }
        c.fillText(line, this.X(b.x), this.Y(center), width);
      });
    }
    c.fillStyle = '#fff'; c.font = `bold ${Math.round(4.2 * k)}px Arial`;
    c.fillText('BİSİKLET PİSTİ', this.X((o.minX + o.maxX) / 2), this.Y((i.minZ + i.maxZ) / 2));
    c.fillStyle = '#10233b'; c.font = `bold ${Math.round(4 * k)}px Arial`;
    c.fillText('K ↑', this.X(0), this.Y(-EXT + 4));
    c.strokeStyle = '#10233b'; c.lineWidth = 4; c.strokeRect(2, 2, this.canvas.width - 4, this.canvas.height - 4);
  }

  /** Harita açıkken her karede çağrılır. */
  draw(info: MapInfo, time: number): void {
    if (!this.miniButton.hidden && time - this.lastMini > 0.1) {
      this.lastMini = time;
      const c = this.miniContext;
      const k = this.s();
      const w = this.mini.width, h = this.mini.height;
      const scale = 1.4;
      c.fillStyle = '#10233b';
      c.fillRect(0, 0, w, h);
      const x = Math.max(0, Math.min(this.base.width - w / scale, this.X(info.x) - w / (2 * scale)));
      const y = Math.max(0, Math.min(this.base.height - h / scale, this.Y(info.z) - h / (2 * scale)));
      c.drawImage(this.base, x, y, w / scale, h / scale, 0, 0, w, h);
      this.marker(c, (this.X(info.x) - x) * scale, (this.Y(info.z) - y) * scale, info, k * scale);
      if (this.miniPlace.textContent !== info.place) this.miniPlace.textContent = info.place;
    }
    if (!this.isOpen) return;
    const c = this.ctx, k = this.s();
    c.drawImage(this.base, 0, 0);
    const px = this.X(info.x), py = this.Y(info.z);
    const pulse = 1 + 0.25 * Math.sin(time * 4);
    c.fillStyle = 'rgba(230,57,70,.28)'; c.beginPath(); c.arc(px, py, 4.2 * k * pulse, 0, 7); c.fill();
    this.marker(c, px, py, info, k);
    c.fillStyle = '#fff'; c.strokeStyle = '#10233b'; c.lineWidth = 4; c.font = `bold ${Math.round(4.2 * k)}px Arial`; c.textAlign = 'center';
    c.strokeText('SEN', px, py - 5 * k); c.fillText('SEN', px, py - 5 * k);
    this.where.textContent = info.indoors ? `İçeridesin: ${info.place} (kapı konumu gösteriliyor)` : `Konum: ${info.place}`;
  }

  private marker(c: CanvasRenderingContext2D, px: number, py: number, info: MapInfo, k: number): void {
    c.save();
    c.translate(px, py);
    c.rotate(Math.atan2(info.dirZ, info.dirX));
    c.fillStyle = '#e63946'; c.strokeStyle = '#fff'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(2.8 * k, 0); c.lineTo(-1.8 * k, 1.9 * k); c.lineTo(-0.8 * k, 0); c.lineTo(-1.8 * k, -1.9 * k); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
}
