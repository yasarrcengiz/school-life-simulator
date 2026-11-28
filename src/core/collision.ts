/**
 * Saf (three.js'ten bağımsız) çarpışma motoru.
 * Dünya, eksen hizalı kutulardan (AABB) oluşur. Karakter dikey bir silindirdir
 * (yarıçap + boy). Hareket küçük alt adımlara bölünür, duvarlara çarpınca
 * "kayma" (sliding) uygulanır, alçak kutulara (<= stepHeight) otomatik çıkılır.
 */

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Kutunun alt yüksekliği (tavan gibi havadaki kutular için). */
  bottom: number;
  /** Kutunun üst yüksekliği; üstüne çıkılabilir. */
  top: number;
  tag?: string;
}

export const STEP_HEIGHT = 0.35;
export const PLAYER_HEIGHT = 2.3;
const MAX_SUBSTEP = 0.2;

export class CollisionWorld {
  readonly boxes: Box[] = [];

  /** Merkez + boyut ile kutu ekler. y0 = tabanın yüksekliği. */
  addBox(cx: number, cz: number, w: number, d: number, h: number, y0 = 0, tag?: string): Box {
    const b: Box = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, bottom: y0, top: y0 + h, tag };
    this.boxes.push(b);
    return b;
  }

  /** (x,z) noktasındaki bir silindir bu dünyada bir engele giriyor mu? */
  collidesAt(x: number, z: number, y: number, radius: number): boolean {
    for (const b of this.boxes) {
      if (!blocks(b, y)) continue;
      if (circleBoxPenetration(x, z, radius, b) > 1e-4) return true;
    }
    return false;
  }

  /** Silindirin ayaklarının altındaki zemin yüksekliği (0 = yer). */
  groundAt(x: number, z: number, y: number, radius: number): number {
    let g = 0;
    const r = radius * 0.7;
    for (const b of this.boxes) {
      if (x < b.minX - r || x > b.maxX + r || z < b.minZ - r || z > b.maxZ + r) continue;
      if (b.bottom > y + STEP_HEIGHT) continue; // havada asılı kutu (tavan)
      if (b.top <= y + STEP_HEIGHT && b.top > g) g = b.top;
    }
    return g;
  }

  /**
   * İstenen konuma hareket et; engellerden dışarı it. Alt adımlarla tünellemeyi
   * (hızlı hareketle duvarın içinden geçmeyi) engeller.
   */
  move(
    x: number, z: number, y: number, dx: number, dz: number, radius: number
  ): { x: number; z: number; hit: boolean } {
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / MAX_SUBSTEP));
    const sx = dx / steps, sz = dz / steps;
    let hit = false;
    for (let i = 0; i < steps; i++) {
      x += sx; z += sz;
      for (let iter = 0; iter < 4; iter++) {
        let moved = false;
        for (const b of this.boxes) {
          if (!blocks(b, y)) continue;
          const p = pushOut(x, z, radius, b);
          if (p) { x += p[0]; z += p[1]; moved = true; hit = true; }
        }
        if (!moved) break;
      }
    }
    return { x, z, hit };
  }

  /**
   * Işın-kutu kesişimi (3B, slab yöntemi). Kamerayı duvar/tavandan korumak için.
   * Dönen değer: ilk çarpma mesafesi veya maxDist.
   */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number): number {
    let best = maxDist;
    for (const b of this.boxes) {
      let t0 = 0, t1 = best;
      const axes: [number, number, number, number][] = [
        [ox, dx, b.minX, b.maxX], [oy, dy, b.bottom, b.top], [oz, dz, b.minZ, b.maxZ]
      ];
      let ok = true;
      for (const [o, d, mn, mx] of axes) {
        if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) { ok = false; break; } continue; }
        let ta = (mn - o) / d, tb = (mx - o) / d;
        if (ta > tb) { const t = ta; ta = tb; tb = t; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < best && t0 > 0) best = t0;
    }
    return best;
  }
}

function blocks(b: Box, y: number): boolean {
  // Ayaklar kutunun üstüne yakınsa (basamak) veya kutu kafanın üstündeyse engel değil.
  if (b.top <= y + STEP_HEIGHT) return false;
  if (b.bottom >= y + PLAYER_HEIGHT) return false;
  return true;
}

/** Daire merkezinin kutuya en yakın noktası; içeri girme miktarı (>0 = çarpışma). */
function circleBoxPenetration(x: number, z: number, r: number, b: Box): number {
  const cx = Math.max(b.minX, Math.min(x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
  const d = Math.hypot(x - cx, z - cz);
  if (d === 0) return r + 1; // merkez kutunun içinde
  return r - d;
}

function pushOut(x: number, z: number, r: number, b: Box): [number, number] | null {
  const cx = Math.max(b.minX, Math.min(x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
  const vx = x - cx, vz = z - cz;
  const d = Math.hypot(vx, vz);
  if (d > 1e-9) {
    if (d >= r) return null;
    const k = (r - d) / d;
    return [vx * k, vz * k];
  }
  // Merkez kutunun içinde: en yakın yüzeyden dışarı it.
  const left = x - b.minX, right = b.maxX - x, up = z - b.minZ, down = b.maxZ - z;
  const m = Math.min(left, right, up, down);
  if (m === left) return [-(left + r), 0];
  if (m === right) return [right + r, 0];
  if (m === up) return [0, -(up + r)];
  return [0, down + r];
}

/** Dikdörtgene (kutuya) olan en kısa yatay uzaklık; etkileşim menzili için. */
export function distToBox(x: number, z: number, b: Box): number {
  const cx = Math.max(b.minX, Math.min(x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
  return Math.hypot(x - cx, z - cz);
}
