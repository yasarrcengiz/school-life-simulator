/** Bisiklet yarışı mantığı (saf): pist yolu, rakip bisikletçiler, ilerleme, sıralama, ödül. */
import { RACE } from '../world/layout';

const W = RACE.waypoints;
const N = W.length;
const SEG = W.map((p, i) => { const q = W[(i + 1) % N]; return Math.hypot(q.x - p.x, q.z - p.z); });
export const LAP_LEN = SEG.reduce((a, b) => a + b, 0);
export const TOTAL_LEN = LAP_LEN * RACE.laps;
export const CHECKPOINTS = N * RACE.laps;
export const CHECK_RADIUS = 7;
const CUM: number[] = [0]; SEG.forEach((l, i) => CUM.push(CUM[i] + l));

/** Yol üzerindeki s (metre, turlar sarılır) konumu; lateral: sağa doğru kayma. */
export function pathPoint(s: number, lateral = 0): { x: number; z: number; yaw: number; corner: boolean } {
  let u = ((s % LAP_LEN) + LAP_LEN) % LAP_LEN, i = 0;
  while (i < N - 1 && u >= SEG[i]) { u -= SEG[i]; i++; }
  const p = W[i], q = W[(i + 1) % N];
  const dx = (q.x - p.x) / SEG[i], dz = (q.z - p.z) / SEG[i];
  const rx = -dz, rz = dx;
  const toEnd = SEG[i] - u;
  return { x: p.x + dx * u + rx * lateral, z: p.z + dz * u + rz * lateral, yaw: Math.atan2(dx, dz), corner: u < 5 || toEnd < 5 };
}

export interface Racer { id: string; s: number; lateral: number; base: number; finishTime: number | null }

/** Rakip hızları: bisiklet (12) altında, gün ilerledikçe artar. */
export function racerSpeeds(day: number): number[] {
  const bump = Math.min(day, 6) * 0.17;
  return [9.4 + bump, 10.2 + bump, 10.9 + bump];
}

export function makeRacers(day: number): Racer[] {
  const sp = racerSpeeds(day);
  const lanes = [0, 1, 3].map(i => RACE.slots[i].z - RACE.waypoints[0].z);
  const starts = [0, 1, 3].map(i => RACE.slots[i].x - RACE.waypoints[0].x);
  return sp.map((v, k) => ({ id: ['Rüzgar', 'Şimşek', 'Fırtına'][k], s: starts[k], lateral: lanes[k], base: v, finishTime: null }));
}

export function stepRacer(r: Racer, dt: number, time: number): void {
  if (r.finishTime !== null) return;
  const cornerSlow = pathPoint(r.s).corner ? 0.86 : 1;
  r.s += r.base * cornerSlow * dt;
  if (r.s >= TOTAL_LEN) { r.s = TOTAL_LEN; r.finishTime = time; }
}

/** Oyuncunun kontrol noktası ilerlemesi. */
export class PlayerRace {
  passed = 0;
  finishTime: number | null = null;

  update(x: number, z: number, time: number): void {
    if (this.passed >= CHECKPOINTS) return;
    const wp = W[(this.passed + 1) % N];
    if (Math.hypot(x - wp.x, z - wp.z) < CHECK_RADIUS) {
      this.passed++;
      if (this.passed >= CHECKPOINTS) this.finishTime = time;
    }
  }

  progress(x: number, z: number): number {
    if (this.passed >= CHECKPOINTS) return TOTAL_LEN;
    const k = this.passed, i = k % N;
    const wp = W[(k + 1) % N];
    const into = Math.max(0, SEG[i] - Math.hypot(x - wp.x, z - wp.z));
    return Math.min(TOTAL_LEN, Math.floor(k / N) * LAP_LEN + CUM[i] + into);
  }
}

/** 1 tabanlı sıra: daha çok ilerleyen önde; bitirenler bitiriş zamanına göre. */
export function placeOf(playerProg: number, playerFinish: number | null, racers: Racer[]): number {
  let place = 1;
  for (const r of racers) {
    const ahead = playerFinish !== null
      ? (r.finishTime !== null && r.finishTime < playerFinish)
      : (r.finishTime !== null || r.s > playerProg);
    if (ahead) place++;
  }
  return place;
}

export function prizeFor(place: number, day: number): number {
  const lvl = Math.floor(day / 2);
  return [100 + 30 * lvl, 60 + 20 * lvl, 30 + 10 * lvl, 10][Math.min(place, 4) - 1];
}
