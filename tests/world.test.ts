import { describe, it, expect } from 'vitest';
import { distToBox } from '../src/core/collision';
import { buildRoomCollision, buildTownCollision } from '../src/world/colliders';
import {
  BUILDINGS, SIDEWALK_OUTER, ROOMS, TOWN_BOUND, SPAWN_TOWN, TREES, roomEntry, InteriorId, RACE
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

  it.each(BUILDINGS.filter(b => b.id !== 'hideout'))('$id girişinden kaldırıma düz yürünebilir', building => {
    const { doorX, doorZ, side, door } = building;
    const distance = -(side ? doorX : doorZ) * door - SIDEWALK_OUTER;
    expect(distance).toBeGreaterThan(0);
    for (let i = 0; i <= 20; i++) {
      const offset = door * distance * i / 20;
      const x = side ? doorX + offset : doorX;
      const z = side ? doorZ : doorZ + offset;
      expect(town.collidesAt(x, z, 0, R)).toBe(false);
    }
  });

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
    const inf = RACE.inner; // iç saha bilerek çitle kapalı
    for (let j = 0; j < fl.nz; j++) for (let i = 0; i < fl.nx; i++) {
      const x = -b + i * step, z = -b + j * step;
      if (x > inf.minX && x < inf.maxX && z > inf.minZ && z < inf.maxZ) continue;
      if (!town.collidesAt(x, z, 0, R)) free++;
    }
    for (let j = 0; j < fl.nz; j++) for (let i = 0; i < fl.nx; i++) {
      const x = -b + i * step, z = -b + j * step;
      if (x > inf.minX && x < inf.maxX && z > inf.minZ && z < inf.maxZ) fl.seen[j * fl.nx + i] = 0;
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

import { NPCS, TRACK_FENCES, SIGNS, TRAFFIC_POLES } from '../src/world/layout';

describe('Yarış pisti ve NPC yerleşimi', () => {
  const town = buildTownCollision();
  const b = TOWN_BOUND;
  const fl = flood(town, SPAWN_TOWN.x, SPAWN_TOWN.z, [-b, b, -b, b], 0.4);

  it('pistteki başlangıç sıralarına şehirden yürüyerek (giriş boşluğundan) ulaşılır', () => {
    for (const s of RACE.slots) {
      expect(town.collidesAt(s.x, s.z, 0, 0.65)).toBe(false); // bisikletle de sığar
      expect(fl.reach(s.x, s.z, 0.5)).toBe(true);
    }
  });
  it('pist boyunca (orta çizgi) serbest ve ulaşılabilir; iç saha çitlerle kapalı', () => {
    for (const w of RACE.waypoints) { expect(town.collidesAt(w.x, w.z, 0, 0.65)).toBe(false); expect(fl.reach(w.x, w.z, 0.5)).toBe(true); }
    const cx = (RACE.inner.minX + RACE.inner.maxX) / 2, cz = (RACE.inner.minZ + RACE.inner.maxZ) / 2;
    expect(fl.reach(cx, cz, 0.5)).toBe(false);
  });
  it('pistin giriş boşluğu bisiklet için yeterince geniş', () => {
    const gx = (RACE.gapX[0] + RACE.gapX[1]) / 2;
    expect(town.collidesAt(gx, RACE.outer.maxZ, 0, 0.65)).toBe(false);
    expect(RACE.gapX[1] - RACE.gapX[0]).toBeGreaterThan(3);
  });
  it('pist çitleri ve tabela/direkler birbirine ve kaldırım yoluna engel olmuyor', () => {
    for (const p of [...TRAFFIC_POLES, ...SIGNS]) expect(Math.abs(p.x) > 6.6 || Math.abs(p.z) > 6.6).toBe(true);
    expect(TRACK_FENCES.length).toBeGreaterThan(8);
  });
  it.each(NPCS.filter(n => n.loc === 'town').map(n => [n.id, n] as const))('şehir NPC %s engelin içinde doğmuyor, yürüyüş noktaları serbest', (_i, n) => {
    if (n.mode !== 'sit') expect(town.collidesAt(n.x, n.z, 0, 0.45)).toBe(false);
    for (const [x, z] of n.path ?? []) expect(town.collidesAt(x, z, 0, 0.45)).toBe(false);
    if (n.path) { const [a, c] = n.path; for (let t = 0; t <= 1; t += 0.02) expect(town.collidesAt(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, 0, 0.45)).toBe(false); }
  });
  it.each(NPCS.filter(n => n.loc !== 'town').map(n => [n.id, n] as const))('iç mekan NPC %s odanın içinde ve engelsiz', (_i, n) => {
    const room = ROOMS[n.loc as InteriorId], w = buildRoomCollision(room);
    expect(Math.abs(n.x)).toBeLessThan(room.w / 2); expect(Math.abs(n.z)).toBeLessThan(room.d / 2);
    if (n.mode === 'stand') expect(w.collidesAt(room.cx + n.x, room.cz + n.z, 0, 0.45)).toBe(false);
    if (n.mode === 'stand') {
      // Oyuncu NPC'nin yanına gelebilmeli
      const e = roomEntry(room), f = flood(w, e.x, e.z, [room.cx - room.w / 2 - 1, room.cx + room.w / 2 + 1, room.cz - room.d / 2 - 1, room.cz + room.d / 2 + 2], 0.2, (_x, z) => z > room.cz + room.d / 2 - 0.1);
      expect(f.reach(room.cx + n.x, room.cz + n.z, 2.4)).toBe(true);
    }
  });
});
