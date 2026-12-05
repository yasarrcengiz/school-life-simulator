/**
 * Basketbol fiziği (saf): yerçekimi, zemin/duvar/panya sekmesi, halka çarpması,
 * sayı algılama ve nişan temelli şut. Koordinatlar dünya (oda merkezi dahil).
 */
import { HOOP } from '../world/layout';

export const BALL_R = 0.24;
export const GRAVITY = 12;

export interface RoomBounds { cx: number; cz: number; w: number; d: number }
export interface BallState { x: number; y: number; z: number; vx: number; vy: number; vz: number; scoredLatch: boolean; resting: boolean }

export class BallSim {
  s: BallState;
  readonly hx: number; readonly hy: number; readonly hz: number; readonly boardZ: number;

  constructor(private room: RoomBounds, spawnX: number, spawnZ: number) {
    this.hx = room.cx + HOOP.x; this.hy = HOOP.y; this.hz = room.cz + HOOP.z; this.boardZ = room.cz + HOOP.boardZ;
    this.s = { x: room.cx + spawnX, y: BALL_R, z: room.cz + spawnZ, vx: 0, vy: 0, vz: 0, scoredLatch: false, resting: true };
  }

  reset(x: number, z: number): void {
    this.s = { x: this.room.cx + x, y: BALL_R, z: this.room.cz + z, vx: 0, vy: 0, vz: 0, scoredLatch: false, resting: true };
  }

  /** Sayı oldu mu (kaç sayı) döndürür. */
  step(dt: number): number {
    if (this.s.resting) return 0;
    let scored = 0;
    const n = Math.max(1, Math.ceil(dt / 0.01));
    const h = dt / n;
    for (let i = 0; i < n; i++) scored += this.sub(h);
    return scored;
  }

  private sub(h: number): number {
    const s = this.s, r = this.room;
    const prevY = s.y;
    s.vy -= GRAVITY * h;
    s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
    // Zemin
    if (s.y < BALL_R) {
      s.y = BALL_R;
      if (s.vy < 0) s.vy = -s.vy * 0.62;
      s.vx *= 0.9; s.vz *= 0.9;
      if (Math.abs(s.vy) < 0.9) {
        s.vy = 0;
        s.vx *= 0.96; s.vz *= 0.96;
        if (Math.hypot(s.vx, s.vz) < 0.15) { s.vx = s.vz = 0; s.resting = true; }
      }
    }
    // Tavan
    if (s.y > 3.6) { s.y = 3.6; s.vy = -Math.abs(s.vy) * 0.4; }
    // Duvarlar
    const minX = r.cx - r.w / 2 + 0.2 + BALL_R, maxX = r.cx + r.w / 2 - 0.2 - BALL_R;
    const minZ = r.cz - r.d / 2 + 0.2 + BALL_R, maxZ = r.cz + r.d / 2 - 0.2 - BALL_R;
    if (s.x < minX) { s.x = minX; s.vx = Math.abs(s.vx) * 0.55; }
    if (s.x > maxX) { s.x = maxX; s.vx = -Math.abs(s.vx) * 0.55; }
    if (s.z < minZ) { s.z = minZ; s.vz = Math.abs(s.vz) * 0.55; }
    if (s.z > maxZ) { s.z = maxZ; s.vz = -Math.abs(s.vz) * 0.55; }
    // Panya
    if (Math.abs(s.x - this.hx) < HOOP.boardHalfW + BALL_R * 0.5 && s.y > HOOP.boardY0 - BALL_R * 0.5 && s.y < HOOP.boardY1 + BALL_R * 0.5
        && s.z - BALL_R < this.boardZ + 0.05 && s.z > this.boardZ - 0.1 && s.vz < 0) {
      s.z = this.boardZ + 0.05 + BALL_R; s.vz = -s.vz * 0.55; s.vx *= 0.92;
    }
    // Halka (simit gibi: en yakın halka noktasına küre çarpışması)
    let dx = s.x - this.hx, dz = s.z - this.hz;
    const d = Math.hypot(dx, dz);
    const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : 1;
    const px = this.hx + nx * HOOP.radius, pz = this.hz + nz * HOOP.radius;
    const vx = s.x - px, vy = s.y - this.hy, vz = s.z - pz;
    const dist = Math.hypot(vx, vy, vz);
    const R = BALL_R + 0.03;
    if (dist < R && dist > 1e-6) {
      const ux = vx / dist, uy = vy / dist, uz = vz / dist;
      s.x = px + ux * R; s.y = this.hy + uy * R; s.z = pz + uz * R;
      const vn = s.vx * ux + s.vy * uy + s.vz * uz;
      if (vn < 0) { s.vx -= 1.6 * vn * ux; s.vy -= 1.6 * vn * uy; s.vz -= 1.6 * vn * uz; }
    }
    // Sayı: halka düzlemini yukarıdan aşağı, halkanın içinden geçerse
    dx = s.x - this.hx; dz = s.z - this.hz;
    let scored = 0;
    if (!s.scoredLatch && prevY > this.hy && s.y <= this.hy && s.vy < 0 && Math.hypot(dx, dz) < HOOP.radius - 0.05) {
      s.scoredLatch = true; scored = 1;
    }
    if (s.y > this.hy + 0.8) s.scoredLatch = false;
    return scored;
  }
}

function wrap(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }

export interface ShotInfo { err: number; assisted: boolean; dist: number }

/**
 * Şut: top, bakış yönüne (aimYaw) fırlatılır. Potaya yakın bakıldıysa hafif nişan yardımı,
 * ayrıca küçük sapma ve güç hatası. Kameranın baktığı yön = (-sin yaw, -cos yaw).
 */
export function shoot(sim: BallSim, from: { x: number; y: number; z: number }, aimYaw: number, rng: () => number): ShotInfo {
  const dx = sim.hx - from.x, dz = sim.hz - from.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(-dx, -dz);
  const err = wrap(aimYaw - bearing);
  const assisted = Math.abs(err) < 0.22;
  const eff = assisted ? err * 0.35 : err;
  const noise = (rng() - 0.5) * 2 * (0.012 + 0.0016 * dist);
  const dir = bearing + eff + noise;
  const power = 1 + (rng() - 0.5) * 0.04;
  const dy = sim.hy + 0.05 - from.y;
  // Tavana (3.6) çarpmadan mümkün olan en dik yay: dik giriş = halkaya sıyırmadan geçiş
  let T = 1.2;
  for (; T > 0.7; T -= 0.02) { const v0 = (dy + 0.5 * GRAVITY * T * T) / T; if (from.y + (v0 * v0) / (2 * GRAVITY) <= 3.45) break; }
  const vh = (dist / T) * power;
  const s = sim.s;
  s.x = from.x; s.y = from.y; s.z = from.z;
  s.vx = -Math.sin(dir) * vh; s.vz = -Math.cos(dir) * vh;
  s.vy = (dy + 0.5 * GRAVITY * T * T) / T;
  s.resting = false; s.scoredLatch = false;
  return { err, assisted, dist };
}
