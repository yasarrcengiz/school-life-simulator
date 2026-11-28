import * as THREE from 'three';
import { DOOR_W, RoomDef, WALL_H, WALL_T } from '../world/layout';
import { Batch, colorMat, glassMat, texMat } from './materials';

/** Bir iç mekanın görsel sahnesi (çarpışma `colliders.ts` içinde, aynı veriden). */
export function buildRoom(r: RoomDef): THREE.Group {
  const g = new THREE.Group();
  const b = new Batch();
  const { cx, cz, w, d } = r;
  const hw = w / 2, hd = d / 2;

  const floorMat =
    r.floor === 'wood' ? texMat(0xb98a5a, 'planks', 2) :
    r.floor === 'court' ? texMat(0xc9a36a, 'planks', 2) :
    texMat(0xd7d1c3, 'tiles', 2);
  const wallMat = texMat(r.wallColor, 'plaster', 4);
  const trim = colorMat(0xf4efe4);
  const ceilMat = colorMat(0xf3eee3);
  const lampMat = colorMat(0xfff4d6, 0.5, 1.6);

  // Zemin
  b.box(cx, -0.1, cz, w + WALL_T, 0.1, d + WALL_T, floorMat, { cast: false });
  // Duvarlar (çarpışma kutularıyla birebir aynı ölçüler)
  b.box(cx, 0, cz - hd, w + WALL_T, WALL_H, WALL_T, wallMat);
  b.box(cx - hw, 0, cz, WALL_T, WALL_H, d, wallMat);
  b.box(cx + hw, 0, cz, WALL_T, WALL_H, d, wallMat);
  const seg = hw - DOOR_W / 2;
  b.box(cx - DOOR_W / 2 - seg / 2, 0, cz + hd, seg, WALL_H, WALL_T, wallMat);
  b.box(cx + DOOR_W / 2 + seg / 2, 0, cz + hd, seg, WALL_H, WALL_T, wallMat);
  // Kapı üstü lento + çıkış tabelası
  b.box(cx, 2.7, cz + hd, DOOR_W, WALL_H - 2.7, WALL_T, wallMat);
  b.box(cx, 2.2, cz + hd - 0.2, 1.0, 0.35, 0.06, colorMat(0x2fbf71, 0.5, 1.4), { cast: false });
  // Kapı eşiği (zemin işareti)
  b.box(cx, 0, cz + hd - 0.7, DOOR_W, 0.03, 1.1, colorMat(0xffd36a, 0.9, 0.5), { cast: false, receive: false });
  // Süpürgelik
  b.box(cx, 0, cz - hd + WALL_T / 2 + 0.05, w - 0.2, 0.25, 0.1, trim, { cast: false });
  b.box(cx - hw + WALL_T / 2 + 0.05, 0, cz, 0.1, 0.25, d - 0.2, trim, { cast: false });
  b.box(cx + hw - WALL_T / 2 - 0.05, 0, cz, 0.1, 0.25, d - 0.2, trim, { cast: false });
  // Tavan ve tavan lambaları
  b.box(cx, WALL_H - 0.14, cz, w + WALL_T, 0.18, d + WALL_T, ceilMat, { cast: false });
  for (const lx of [-w / 4, w / 4]) for (const lz of [-d / 4, d / 4]) {
    b.box(cx + lx, WALL_H - 0.2, cz + lz, 1.2, 0.06, 0.6, lampMat, { cast: false, receive: false });
  }
  // Yan duvar pencereleri
  for (const sx of [-1, 1]) for (const wz of [-d / 4, d / 4]) {
    b.box(cx + sx * (hw - WALL_T / 2 - 0.02), 1.3, cz + wz, 0.06, 1.5, 2.2, glassMat(), { cast: false });
  }

  // Mobilyalar
  for (const f of r.furniture) {
    const mat = f.glow ? colorMat(f.color, 0.4, 1.0) : f.tex === 'wood' ? texMat(f.color, 'planks', 1.5) : colorMat(f.color);
    b.box(cx + f.x, f.y0 ?? 0, cz + f.z, f.w, f.h, f.d, mat, { cast: f.collide !== false || (f.h > 0.3), receive: true });
  }
  b.build(g);
  return g;
}
