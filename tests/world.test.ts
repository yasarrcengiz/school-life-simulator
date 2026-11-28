import { describe, it, expect } from 'vitest';
import { distToBox } from '../src/core/collision';
import { buildRoomCollision, buildTownCollision } from '../src/world/colliders';
import {
  BUILDINGS, ROOMS, TOWN_BOUND, SPAWN_TOWN, TREES, roomEntry, InteriorId
} from '../src/world/layout';
import type { CollisionWorld } from '../src/core/collision';

const R = 0.4;

/** Izgara üzerinde BFS: başlangıçtan ulaşılabilen hücreler. */
function flood(w: CollisionWorld, sx: number, sz: number, bounds: [number, number, number, number], step: number,
  stop: (x: number, z: number) => boolean = () => false) {
  const [x0, x1, z0, z1] = bounds;
  const nx = Math.floor((x1 - x0) / step) + 1, nz = Math.floor((z1 - z0) / step) + 1;
  const seen = new Uint8Array(nx * nz);
  const idx = (i: number, j: number) => j * nx + i;
  const si = Math.round((sx - x0) / step), sj = Math.round((sz - z0) / step);
  const q: number[] = [idx(si, sj)];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop()!;
    const i = c % nx, j = (c - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
      const k = idx(ni, nj);
      if (seen[k]) continue;
      if (w.collidesAt(x0 + ni * step, z0 + nj * step, 0, R)) continue;
      seen[k] = 1;
      if (!stop(x0 + ni * step, z0 + nj * step)) q.push(k); // çıkış çizgisi: oyun burada odadan çıkarır
    }
  }
  const reach = (x: number, z: number, r: number) => {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!seen[idx(i, j)]) continue;
      if (Math.hypot(x0 + i * step - x, z0 + j * step - z) <= r) return true;
    }
    return false;
  };
  return { reach, seen, nx, nz };
}

describe('Şehir', () => {
  const town = buildTownCollision();
  const step = 0.4;
  const b = TOWN_BOUND;
  const fl = flood(town, SPAWN_TOWN.x, SPAWN_TOWN.z, [-b, b, -b, b], step);

  it('başlangıç noktası bir engelin içinde değil', () => {
    expect(town.collidesAt(SPAWN_TOWN.x, SPAWN_TOWN.z, 0, R)).toBe(false);
  });

  it.each(BUILDINGS.map(x => [x.id, x] as const))('%s kapısına yürüyerek ulaşılır', (_id, bd) => {
    expect(town.collidesAt(bd.doorX, bd.doorZ, 0, R)).toBe(false);
    expect(fl.reach(bd.doorX, bd.doorZ, 0.5)).toBe(true);
  });

  it.each(BUILDINGS.map(x => [x.id, x] as const))('%s çıkış doğma noktası serbest ve ulaşılabilir', (_id, bd) => {
    expect(town.collidesAt(bd.exitX, bd.exitZ, 0, 0.65)).toBe(false); // bisikletle de
    expect(fl.reach(bd.exitX, bd.exitZ, 0.5)).toBe(true);
  });

  it('bina kapılarının etkileşim noktası kendi binasından yeterince yakın', () => {
    for (const bd of BUILDINGS) {
      const box = town.boxes.find(x => x.tag === 'building:' + bd.id)!;
      expect(distToBox(bd.doorX, bd.doorZ, box)).toBeLessThan(1.6);
    }
  });

  it('hiçbir ağaç yola veya binaya yerleştirilmemiş', () => {
    for (const t of TREES) {
      expect(Math.abs(t.x) > 8 && Math.abs(t.z) > 8).toBe(true);
      expect(BUILDINGS.some(bd => Math.abs(t.x - bd.x) < bd.w / 2 + 1 && Math.abs(t.z - bd.z) < bd.d / 2 + 1)).toBe(false);
    }
  });

  it('haritanın büyük çoğunluğu birbirine bağlı (kapalı cep yok)', () => {
    let free = 0;
    for (let j = 0; j < fl.nz; j++) for (let i = 0; i < fl.nx; i++) {
      if (!town.collidesAt(-b + i * step, -b + j * step, 0, R)) free++;
    }
    let reachable = 0;
    for (let k = 0; k < fl.seen.length; k++) reachable += fl.seen[k];
    expect(reachable / free).toBeGreaterThan(0.995);
  });
});

describe.each(Object.keys(ROOMS) as InteriorId[])('İç mekan: %s', (id) => {
  const room = ROOMS[id];
  const w = buildRoomCollision(room);
  const e = roomEntry(room);
  const bounds: [number, number, number, number] =
    [room.cx - room.w / 2 - 2, room.cx + room.w / 2 + 2, room.cz - room.d / 2 - 2, room.cz + room.d / 2 + 3];
  const exitLine = room.cz + room.d / 2 - 0.1; // oyundaki otomatik çıkış çizgisi
  const fl = flood(w, e.x, e.z, bounds, 0.2, (_x, z) => z > exitLine);

  it('giriş noktası serbest', () => {
    expect(w.collidesAt(e.x, e.z, 0, R)).toBe(false);
  });

  it('kapı boşluğundan çıkış çizgisine ulaşılır (odadan çıkılabilir)', () => {
    expect(fl.reach(room.cx, room.cz + room.d / 2 + 0.05, 0.25)).toBe(true);
  });

  it('duvarlardan sızılamaz: oda dışındaki yan/arka bölgeye ulaşılamaz', () => {
    expect(fl.reach(room.cx - room.w / 2 - 1.5, room.cz, 0.3)).toBe(false);
    expect(fl.reach(room.cx + room.w / 2 + 1.5, room.cz, 0.3)).toBe(false);
    expect(fl.reach(room.cx, room.cz - room.d / 2 - 1.5, 0.3)).toBe(false);
  });

  it('her etkileşim noktasına menzil içinden ulaşılır', () => {
    for (const it of room.interactions) {
      const ax = room.cx + it.x, az = room.cz + it.z;
      let ok = false;
      for (let k = 0; k < fl.seen.length && !ok; k++) {
        if (!fl.seen[k]) continue;
        const i = k % fl.nx, j = (k - i) / fl.nx;
        const px = bounds[0] + i * 0.2, pz = bounds[2] + j * 0.2;
        const d = it.rect
          ? distToBox(px, pz, { minX: room.cx + it.rect.x - it.rect.w / 2, maxX: room.cx + it.rect.x + it.rect.w / 2,
              minZ: room.cz + it.rect.z - it.rect.d / 2, maxZ: room.cz + it.rect.z + it.rect.d / 2, bottom: 0, top: 1 })
          : Math.hypot(px - ax, pz - az);
        if (d <= it.reach) ok = true;
      }
      expect(ok, `${it.name} (${it.action}) menzil içinden ulaşılamıyor`).toBe(true);
    }
  });

  it('mobilya birbirinin içinde değil ve duvar dışına taşmıyor', () => {
    for (const f of room.furniture) {
      expect(Math.abs(f.x) + f.w / 2).toBeLessThanOrEqual(room.w / 2);
      expect(Math.abs(f.z) + f.d / 2).toBeLessThanOrEqual(room.d / 2);
    }
  });
});
