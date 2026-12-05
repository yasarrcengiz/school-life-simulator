/**
 * Saf trafik simülasyonu (three.js yok): şeritler, trafik ışıkları, kuyruk,
 * yayalara/oyuncuya fren. Araçlar yürüme (5.2), koşma (9) ve bisikletten (12) hızlıdır.
 */
import { LANES, LaneDef, SIGNAL_CYCLES, SignalId } from '../world/layout';

export type SignalState = 'green' | 'yellow' | 'red';
export const CAR_LEN = 4;
export const CAR_W = 2.05;
export const LOOP = 112;
const ACCEL = 7, DECEL = 14, MARGIN = 1.8;

export function signalState(id: SignalId, t: number): SignalState {
  if (id === 'school') {
    const c = SIGNAL_CYCLES.school, u = t % c.total;
    return u < c.green ? 'green' : u < c.green + c.yellow ? 'yellow' : 'red';
  }
  const j = SIGNAL_CYCLES.junction, u = t % j.total;
  const nsY = j.nsGreen + j.yellow, ar = nsY + j.allRed, ewEnd = ar + j.ewGreen, ewY = ewEnd + j.yellow;
  if (id === 'junctionNS') return u < j.nsGreen ? 'green' : u < nsY ? 'yellow' : 'red';
  return u >= ar && u < ewEnd ? 'green' : u >= ewEnd && u < ewY ? 'yellow' : 'red';
}

/** Okul geçidinde yayalar için yeşil adam: araç ışığı kırmızıyken (1 sn tampon ile). */
export function pedestrianWalk(t: number): boolean {
  const c = SIGNAL_CYCLES.school, u = t % c.total;
  return u >= c.green + c.yellow + 1 && u < c.total - 1;
}

export interface SimCar { id: number; lane: LaneDef; s: number; v: number }
export interface Obstacle { x: number; z: number; r: number }

export class TrafficSim {
  cars: SimCar[] = [];
  t = 0;

  constructor() {
    let id = 0;
    LANES.forEach((lane, li) => {
      const spacing = (2 * LOOP) / lane.cars;
      for (let k = 0; k < lane.cars; k++) {
        let s = -LOOP + k * spacing + li * 17;
        if (s > LOOP) s -= 2 * LOOP;
        this.cars.push({ id: id++, lane, s, v: 0 });
      }
    });
  }

  /** Aracın dünya konumu. */
  pos(c: SimCar): { x: number; z: number } {
    return c.lane.axis === 'z' ? { x: c.lane.fixed, z: c.s } : { x: c.s, z: c.lane.fixed };
  }

  /** Önündeki en yakın engele kadar boşluk (ön tampon → engel). */
  private gapAhead(c: SimCar, obstacles: Obstacle[]): number {
    const L = c.lane, d = L.dir;
    let gap = Infinity;
    for (const o of this.cars) {
      if (o === c || o.lane !== L) continue;
      let a = ((o.s - c.s) * d) % (2 * LOOP);
      if (a < 0) a += 2 * LOOP;
      gap = Math.min(gap, a - CAR_LEN);
    }
    const front = c.s + d * CAR_LEN / 2;
    for (const st of L.stops) {
      const state = signalState(st.signal, this.t);
      if (state === 'green') continue;
      const dl = (st.s - front) * d;
      if (dl < -0.3 || dl > 80) continue;
      if (state === 'yellow' && dl < (c.v * c.v) / (2 * DECEL)) continue; // duramaz: geç
      gap = Math.min(gap, Math.max(dl, 0));
    }
    for (const ob of obstacles) {
      const lateral = L.axis === 'z' ? ob.x : ob.z, along = L.axis === 'z' ? ob.z : ob.x;
      if (Math.abs(lateral - L.fixed) > CAR_W / 2 + ob.r + 0.5) continue;
      const ahead = (along - front) * d - ob.r;
      if (ahead > -0.5 && ahead < 80) gap = Math.min(gap, Math.max(ahead, 0));
    }
    return gap;
  }

  update(dt: number, obstacles: Obstacle[] = []): void {
    this.t += dt;
    for (const c of this.cars) {
      const gap = this.gapAhead(c, obstacles);
      const stopDist = (c.v * c.v) / (2 * DECEL) + MARGIN;
      if (gap < stopDist) {
        const need = (c.v * c.v) / (2 * Math.max(gap - 0.8, 0.15));
        c.v = Math.max(0, c.v - Math.min(Math.max(DECEL, need), 45) * dt);
      } else if (c.v < c.lane.speed) {
        c.v = Math.min(c.lane.speed, c.v + ACCEL * dt);
      }
      if (gap <= 0.6) c.v = 0;
    }
    for (const c of this.cars) {
      c.s += c.lane.dir * c.v * dt;
      if (c.s > LOOP) c.s -= 2 * LOOP;
      if (c.s < -LOOP) c.s += 2 * LOOP;
    }
  }
}
