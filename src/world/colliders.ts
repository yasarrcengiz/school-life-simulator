import { CollisionWorld } from '../core/collision';
import { OUTDOOR_SOLIDS } from './district';
import {
  BENCHES, BUILDINGS, DOOR_W, FENCE_SEGMENTS, LAMPS, PED_POLES, RoomDef, SIGNS, TRACK_FENCES, TRAFFIC_POLES, TREES, WALL_H, WALL_T
} from './layout';

/** Şehrin çarpışma dünyası: binalar, ağaç gövdeleri, banklar, lambalar, çit. */
export function buildTownCollision(): CollisionWorld {
  const w = new CollisionWorld();
  for (const prop of OUTDOOR_SOLIDS) w.addBox(prop.x, prop.z, prop.w, prop.d, prop.h, 0, 'district');
  for (const b of BUILDINGS) w.addBox(b.x, b.z, b.w, b.d, b.h + 0.4, 0, 'building:' + b.id);
  for (const t of TREES) w.addBox(t.x, t.z, 0.7, 0.7, 2.4, 0, 'tree');
  for (const b of BENCHES) w.addBox(b.x, b.z, 3, 0.9, 0.5, 0, 'bench');
  for (const l of LAMPS) w.addBox(l.x, l.z, 0.35, 0.35, 5, 0, 'lamp');
  for (const f of FENCE_SEGMENTS) {
    const cx = (f.x1 + f.x2) / 2, cz = (f.z1 + f.z2) / 2;
    w.addBox(cx, cz, Math.max(0.2, Math.abs(f.x2 - f.x1)), Math.max(0.2, Math.abs(f.z2 - f.z1)), 1.1, 0, 'fence');
  }
  for (const f of TRACK_FENCES) w.addBox(f.cx, f.cz, f.w, f.d, 1.0, 0, 'trackfence');
  for (const p of TRAFFIC_POLES) w.addBox(p.x, p.z, 0.3, 0.3, 4.6, 0, 'signalpole');
  for (const p of PED_POLES) w.addBox(p.x, p.z, 0.25, 0.25, 3, 0, 'pedpole');
  for (const g of SIGNS) w.addBox(g.x, g.z, 0.25, 0.25, 2.8, 0, 'signpost');
  return w;
}

/** Bir odanın çarpışma dünyası: dört duvar (kapı boşluklu), tavan, mobilyalar. */
export function buildRoomCollision(r: RoomDef): CollisionWorld {
  const w = new CollisionWorld();
  const { cx, cz } = r;
  const hw = r.w / 2, hd = r.d / 2;
  // Arka duvar ve yan duvarlar
  w.addBox(cx, cz - hd, r.w + WALL_T, WALL_T, WALL_H, 0, 'wall');
  w.addBox(cx - hw, cz, WALL_T, r.d, WALL_H, 0, 'wall');
  w.addBox(cx + hw, cz, WALL_T, r.d, WALL_H, 0, 'wall');
  // Ön duvar: ortada kapı boşluğu
  const seg = hw - DOOR_W / 2;
  w.addBox(cx - DOOR_W / 2 - seg / 2, cz + hd, seg, WALL_T, WALL_H, 0, 'wall');
  w.addBox(cx + DOOR_W / 2 + seg / 2, cz + hd, seg, WALL_T, WALL_H, 0, 'wall');
  // Tavan (kamerayı da engeller)
  w.addBox(cx, cz, r.w + WALL_T, r.d + WALL_T, 0.18, WALL_H - 0.14, 'ceiling');
  for (const f of r.furniture) {
    if (f.collide === false) continue;
    w.addBox(r.cx + f.x, r.cz + f.z, f.w, f.d, f.h, f.y0 ?? 0, 'furniture');
  }
  return w;
}
