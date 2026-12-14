import * as THREE from 'three';
import { SEASONS } from '../core/adventure';
import type { Season } from '../core/adventure';
import {
  BENCHES, BUILDINGS, BuildingDef, FENCE_SEGMENTS, LAMPS, PLAYGROUND, ROAD_HALF, SIDEWALK_OUTER, WALKWAYS, TOWN_BOUND, TREES, seededRandom
} from '../world/layout';
import { Batch, colorMat, glassMat, texMat } from './materials';
import { buildRoadside } from './roadside';

export interface TownScene {
  group: THREE.Group;
  update(dt: number, t: number): void;
  setSeason(season: Season): void;
}

const SW_IN = ROAD_HALF, SW_OUT = SIDEWALK_OUTER, SW_W = SW_OUT - SW_IN;
const EDGE = TOWN_BOUND + 1;

function nameplate(text: string, color: number, w: number): THREE.Mesh {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#' + color.toString(16).padStart(6, '0');
  c.fillRect(0, 0, 512, 128);
  c.strokeStyle = '#f6d37a'; c.lineWidth = 8; c.strokeRect(5, 5, 502, 118);
  c.fillStyle = '#fff'; c.font = 'bold 50px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 256, 66, 476);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: tex }));
  return m;
}

function buildBuilding(b: BuildingDef, batch: Batch, group: THREE.Group): void {
  const wallMat = texMat(b.wallColor, b.wall === 'brick' ? 'bricks' : b.wall === 'stone' ? 'stone' : 'plaster', 4);
  const roofMat = texMat(b.roofColor, 'tiles', 2);
  const trim = colorMat(0xf1e6d2);
  const dark = colorMat(0x29384d);
  const doorMat = texMat(0x7a4a2c, 'planks', 1.5);

  // Gövde + çatı (kademeli voxel çatı)
  batch.box(b.x, 0, b.z, b.w, b.h, b.d, wallMat);
  batch.box(b.x, b.h, b.z, b.w + 0.7, 0.4, b.d + 0.7, roofMat);
  batch.box(b.x, b.h + 0.4, b.z, b.w - 1.6, 0.45, b.d - 1.6, roofMat);
  batch.box(b.x, b.h + 0.85, b.z, b.w - 4, 0.4, b.d - 3.4, roofMat);
  // Kat çizgisi
  const floors = Math.max(1, Math.floor(b.h / 3.2));
  for (let f = 1; f < floors; f++) batch.box(b.x, f * (b.h / floors) - 0.08, b.z, b.w + 0.16, 0.16, b.d + 0.16, trim, { cast: false });
  // Temel kuşağı
  batch.box(b.x, 0, b.z, b.w + 0.2, 0.45, b.d + 0.2, colorMat(0x9a958a), { cast: false });

  // Pencereler: dört cephe
  const fh = b.h / floors;
  const place = (alongX: boolean, sign: 1 | -1) => {
    const len = alongX ? b.w : b.d;
    const faceOff = (alongX ? b.d : b.w) / 2;
    for (let f = 0; f < floors; f++) {
      for (let t = -len / 2 + 1.5; t < len / 2 - 0.8; t += 2.5) {
        const onDoorFace = alongX !== b.side && sign === b.door;
        if (onDoorFace && f === 0 && Math.abs(t) < 2.0) continue;
        const y0 = f * fh + 1.25;
        const px = alongX ? b.x + t : b.x + sign * (faceOff + 0.04);
        const pz = alongX ? b.z + sign * (faceOff + 0.04) : b.z + t;
        const sw = alongX ? 1.15 : 0.12, sd = alongX ? 0.12 : 1.15;
        batch.box(px, y0, pz, sw + (alongX ? 0.25 : 0), 1.3, sd + (alongX ? 0 : 0.25), dark, { cast: false });
        const gx = alongX ? px : px + sign * 0.05, gz = alongX ? pz + sign * 0.05 : pz;
        batch.box(gx, y0 + 0.1, gz, alongX ? 0.95 : 0.06, 1.1, alongX ? 0.06 : 0.95, glassMat(), { cast: false });
      }
    }
  };
  place(true, 1); place(true, -1); place(false, 1); place(false, -1);

  // Kapı: çerçeve, kanat, saçak, kapı önü işareti
  const front = b.side ? b.z : b.x;
  const face = b.side ? b.x + b.door * b.w / 2 : b.z + b.door * b.d / 2;
  const facade: Batch['box'] = (x, y, z, w, h, d, mat, opts) => {
    if (b.side) batch.box(z, y, x, d, h, w, mat, opts);
    else batch.box(x, y, z, w, h, d, mat, opts);
  };
  const dz = face + b.door * 0.12;
  facade(front, 0, dz, 2.3, 2.55, 0.3, dark, { cast: false });
  facade(front, 0, dz + b.door * 0.06, 1.7, 2.3, 0.2, doorMat, { cast: false });
  facade(front + 0.55 * b.door, 1.0, dz + b.door * 0.2, 0.12, 0.12, 0.1, colorMat(0xf2c14e), { cast: false });
  facade(front, 2.6, face + b.door * 0.7, 3.4, 0.2, 1.6, colorMat(0xe9e3d5));
  facade(front, 0, face + b.door * 1.4, 2.6, 0.06, 1.4, colorMat(0xffd36a, 0.9, 0.6), { cast: false, receive: false });

  // Keep the whole board between the top of the canopy and the roof.
  const bottom = 2.88;
  const width = Math.min((b.side ? b.d : b.w) * 0.6, 6.5, (b.h - 0.08 - bottom) * 4);
  facade(front, 2.76, face + b.door * 1.44, width * 0.5, 0.16, 0.14, trim);
  const sign = nameplate(b.label, b.signColor, width);
  const offset = face + b.door * 1.52;
  sign.position.set(b.side ? offset : b.x, bottom + width / 8, b.side ? b.z : offset);
  sign.rotation.y = b.side ? b.door * Math.PI / 2 : b.door === -1 ? Math.PI : 0;
  group.add(sign);
}

function buildTree(x: number, z: number, batch: Batch, leaf: THREE.MeshStandardMaterial, trunk: THREE.MeshStandardMaterial, k: number): void {
  batch.box(x, 0, z, 0.65, 2.4, 0.65, trunk);
  const s = 2.6 + k * 0.9;
  batch.box(x, 2.0, z, s, s, s, leaf);
  batch.box(x, 2.0 + s, z, s * 0.62, s * 0.62, s * 0.62, leaf);
}

export function buildTown(): TownScene {
  const group = new THREE.Group();
  const batch = new Batch();
  const grass = texMat(0x6fa955, 'noise', 2).clone();
  const asphalt = texMat(0x424d5a, 'asphalt', 4);
  const sidewalk = texMat(0xc4c4b7, 'stone', 2);
  const line = colorMat(0xf4e8b8, 0.9);
  const white = colorMat(0xf2eee4);

  // Zemin (üst yüzey y=0) ve çevre
  batch.box(0, -0.5, 0, TOWN_BOUND * 2 + 12, 0.5, TOWN_BOUND * 2 + 12, grass, { cast: false });
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: 0x5d9448, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.06; outer.receiveShadow = true;
  group.add(outer);

  // Yollar (kesişimde üst üste binmesin diye bölünmüş: z-fighting yok)
  batch.box(0, 0, 0, ROAD_HALF * 2, 0.06, EDGE * 2, asphalt, { cast: false });
  const hl = EDGE - ROAD_HALF;
  batch.box(-(ROAD_HALF + hl / 2), 0, 0, hl, 0.06, ROAD_HALF * 2, asphalt, { cast: false });
  batch.box(ROAD_HALF + hl / 2, 0, 0, hl, 0.06, ROAD_HALF * 2, asphalt, { cast: false });
  // Kaldırımlar (dört köşe, çakışmasız)
  for (const sx of [-1, 1] as const) for (const sz of [-1, 1] as const) {
    const lenZ = EDGE - SW_IN, lenX = EDGE - SW_OUT;
    batch.box(sx * (SW_IN + SW_W / 2), 0, sz * (SW_IN + lenZ / 2), SW_W, 0.14, lenZ, sidewalk, { cast: false });
    batch.box(sx * (SW_OUT + lenX / 2), 0, sz * (SW_IN + SW_W / 2), lenX, 0.14, SW_W, sidewalk, { cast: false });
  }
  for (const p of WALKWAYS) {
    batch.box(p.x, 0, p.z, p.w, 0.03, p.d, sidewalk, { cast: false });
  }
  // Orta çizgiler
  for (let v = -EDGE + 4; v < EDGE - 2; v += 7) {
    if (Math.abs(v) < 8) continue;
    batch.box(0, 0.06, v, 0.22, 0.02, 3, line, { cast: false, receive: false });
    batch.box(v, 0.06, 0, 3, 0.02, 0.22, line, { cast: false, receive: false });
  }
  // Yaya geçitleri
  for (const side of [-1, 1]) {
    for (let i = -2.5; i <= 2.5; i += 1) {
      batch.box(i * 1.1, 0.06, side * (ROAD_HALF + 0.9 - 0.6), 0.55, 0.02, 2.2, white, { cast: false, receive: false });
      batch.box(side * (ROAD_HALF + 0.3), 0.06, i * 1.1, 2.2, 0.02, 0.55, white, { cast: false, receive: false });
    }
  }

  // Binalar
  for (const b of BUILDINGS) buildBuilding(b, batch, group);

  // Okul oyun alanı + çit
  batch.box(PLAYGROUND.x, 0, PLAYGROUND.z, PLAYGROUND.w, 0.04, PLAYGROUND.d, texMat(0x4b9ac1, 'court', 3), { cast: false });
  batch.box(PLAYGROUND.x, 0.04, PLAYGROUND.z, PLAYGROUND.w - 1, 0.015, 0.12, white, { cast: false, receive: false });
  batch.box(PLAYGROUND.x, 0.04, PLAYGROUND.z, 0.12, 0.015, PLAYGROUND.d - 1, white, { cast: false, receive: false });
  const yellow = colorMat(0xf3c44f);
  for (const f of FENCE_SEGMENTS) {
    const len = Math.hypot(f.x2 - f.x1, f.z2 - f.z1);
    const cx = (f.x1 + f.x2) / 2, cz = (f.z1 + f.z2) / 2;
    const alongX = Math.abs(f.x2 - f.x1) > Math.abs(f.z2 - f.z1);
    batch.box(cx, 0.75, cz, alongX ? len : 0.1, 0.12, alongX ? 0.1 : len, yellow);
    const n = Math.max(2, Math.round(len / 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      batch.box(f.x1 + (f.x2 - f.x1) * t, 0, f.z1 + (f.z2 - f.z1) * t, 0.16, 1.1, 0.16, yellow);
    }
  }

  // Ağaçlar (seeded: her açılışta aynı şehir)
  const leaf = texMat(0x3f8a4a, 'noise', 1.5).clone(), trunk = texMat(0x765036, 'planks', 1);
  const rnd = seededRandom(99);
  for (const t of TREES) buildTree(t.x, t.z, batch, leaf, trunk, rnd());

  // Banklar
  const wood = texMat(0x98623d, 'planks', 1.5), ironM = colorMat(0x2b3440);
  for (const b of BENCHES) {
    batch.box(b.x, 0.42, b.z, 3, 0.12, 0.7, wood);
    batch.box(b.x, 0.7, b.z + 0.3, 3, 0.5, 0.12, wood);
    batch.box(b.x - 1.3, 0, b.z, 0.14, 0.42, 0.6, ironM);
    batch.box(b.x + 1.3, 0, b.z, 0.14, 0.42, 0.6, ironM);
  }
  // Sokak lambaları
  const lampHead = colorMat(0xfff1c2, 0.5, 1.4);
  for (const l of LAMPS) {
    batch.box(l.x, 0, l.z, 0.16, 4.6, 0.16, ironM);
    batch.box(l.x, 4.55, l.z, 0.6, 0.18, 0.6, lampHead, { cast: false });
  }

  // Uzak tepeler: ufuk çizgisi/atmosfer
  const hillMat = texMat(0x4a7d4a, 'noise', 8);
  const hr = seededRandom(5);
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2, r = 165 + hr() * 25;
    const h = 12 + hr() * 30, s = 28 + hr() * 22;
    batch.box(Math.cos(a) * r, -1, Math.sin(a) * r, s, h, s, hillMat, { cast: false, receive: false });
  }

  const roadside = buildRoadside(batch, group);
  batch.build(group);

  // Bulutlar (yavaşça sürüklenir)
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.55 });
  const clouds: THREE.Group[] = [];
  const cr = seededRandom(31);
  for (let i = 0; i < 14; i++) {
    const c = new THREE.Group();
    const n = 3 + Math.floor(cr() * 4);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(6 + cr() * 8, 2 + cr() * 1.5, 5 + cr() * 5), cloudMat);
      m.position.set(k * 5 - n * 2.5, cr() * 1.5, (cr() - 0.5) * 5);
      c.add(m);
    }
    c.position.set((cr() - 0.5) * 360, 55 + cr() * 25, (cr() - 0.5) * 360);
    group.add(c); clouds.push(c);
  }

  let season: Season | undefined;
  return {
    group,
    setSeason(next: Season) {
      if (next === season) return;
      season = next;
      grass.map = texMat(SEASONS[season].grass, 'noise', 2).map;
      leaf.map = texMat(SEASONS[season].leaves, 'noise', 1.5).map;
      outer.material.color.setHex(SEASONS[season].grass).multiplyScalar(0.86);
    },
    update(dt: number, t: number) {
      roadside.update(t);
      for (const c of clouds) {
        c.position.x += dt * 1.6;
        if (c.position.x > 190) c.position.x = -190;
      }
    }
  };
}
