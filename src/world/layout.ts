/**
 * Dünya düzeni: yalnızca veri (three.js yok). Hem 3B sahneyi kuran kod hem de
 * çarpışma/erişilebilirlik testleri aynı veriyi kullanır.
 */

import { CLEANUP_SPOTS, DISTRICTS, GARDEN_PLOTS, OUTDOOR, TREASURES, districtRooms, districtStation } from './district';
import type { DistrictRoomId } from './district';

export type CampusRoomId = 'library' | 'scienceRoom' | 'languageRoom' | 'canteen' | 'recess';
export type LocationId = 'town' | 'market' | 'home' | 'school' | 'sports' | 'club' | CampusRoomId | DistrictRoomId;
export type InteriorId = Exclude<LocationId, 'town'>;

export const TOWN_BOUND = 125;
export const WALL_T = 0.35;
export const WALL_H = 4;
export const DOOR_W = 1.9;

/** Deterministik rastgele sayı üretici (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ ŞEHİR ------------------------------ */

export interface BuildingDef {
  id: InteriorId;
  label: string;
  doorName: string;
  x: number; z: number; w: number; d: number; h: number;
  wall: 'plaster' | 'brick' | 'stone';
  wallColor: number; roofColor: number; signColor: number;
  /** Yan cephede kapı x eksenine, diğerlerinde z eksenine bakar. */
  side: boolean;
  door: 1 | -1;
  /** Kapının hemen önündeki etkileşim noktası. */
  doorX: number; doorZ: number;
  /** Binadan çıkınca karakterin doğacağı nokta. */
  exitX: number; exitZ: number;
}

function building(
  id: InteriorId, label: string, doorName: string,
  x: number, z: number, w: number, d: number, h: number,
  wall: BuildingDef['wall'], wallColor: number, roofColor: number, signColor: number, door: 1 | -1, side = false
): BuildingDef {
  const dx = side ? door : 0, dz = side ? 0 : door;
  return {
    id, label, doorName, x, z, w, d, h, wall, wallColor, roofColor, signColor, door,
    side, doorX: x + dx * (w / 2 + 1.1), doorZ: z + dz * (d / 2 + 1.1),
    exitX: x + dx * (w / 2 + 2.6), exitZ: z + dz * (d / 2 + 2.6)
  };
}

export const BUILDINGS: BuildingDef[] = [
  building('school', 'OKUL', 'Okul kapısı', -18, -19, 17, 12, 7, 'brick', 0xe8d6b5, 0x3e6f9e, 0x244e78, 1),
  building('market', 'MARKET', 'Market kapısı', 19, -19, 12, 10, 5, 'plaster', 0xe6c49b, 0x9a5547, 0x356b49, 1),
  building('home', 'AİLE EVİ', 'Ev kapısı', -18, 20, 12, 11, 5, 'plaster', 0xe8d8c0, 0x9d5144, 0x7b4b35, -1),
  building('sports', 'SPOR ALANI', 'Spor alanı kapısı', 18.5, 21, 12, 10, 5, 'stone', 0xb6c9d9, 0x526f91, 0x426c91, -1),
  building('club', 'KULÜP EVİ', 'Kulüp evi kapısı', 18, 38, 8, 10, 4, 'plaster', 0xe7cfa1, 0x536f53, 0x3d614f, -1, true),
  ...DISTRICTS.map(b => building(b.id, b.sign, b.name + ' kapısı', b.x, b.z, b.w, b.d, b.h, 'plaster', b.color, b.accent, b.accent, b.door, b.side))
];

/** Yol/kaldırım şeritleri (yarı genişlikler); ağaç yerleşimi için. */
export const ROAD_HALF = 6.5;
export const SIDEWALK_OUTER = 8.3;

export interface Rect { x: number; z: number; w: number; d: number }

/** Okul avlusu (okulun önü, kaldırıma taşmaz) ve çitleri. */
export const PLAYGROUND: Rect = { x: -18, z: -10.8, w: 14, d: 3.6 };

export const WALKWAYS: Rect[] = BUILDINGS.filter(b => b.id !== 'hideout').map(b => {
  const face = b.side ? Math.abs(b.x) - b.w / 2 : Math.abs(b.z) - b.d / 2;
  const length = face - SIDEWALK_OUTER;
  const middle = -b.door * (SIDEWALK_OUTER + length / 2);
  return b.side ? { x: middle, z: b.z, w: length, d: 2.8 }
    : { x: b.x, z: middle, w: 2.8, d: length };
});

export const BENCHES: { x: number; z: number }[] = [
  { x: 11, z: 10.5 }, { x: 16, z: 10.5 }, { x: 21, z: 10.5 }, { x: 26, z: 10.5 },
  { x: -22.5, z: -10.5 }, { x: -30, z: 10.5 }
];

export const LAMPS: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  for (let v = -96; v <= 96; v += 16) {
    if (Math.abs(v) < 8) continue;
    out.push({ x: -8.4, z: v }, { x: 8.4, z: -v });
    out.push({ x: v, z: -8.4 }, { x: -v, z: 8.4 });
  }
  return out.filter(l => !nearBuilding(l.x, l.z, 1));
})();

function nearBuilding(x: number, z: number, m: number): boolean {
  return BUILDINGS.some(b => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);
}


/* ------------------------------ BİSİKLET YARIŞ PİSTİ ------------------------------ */

/** Dikdörtgen pist (saat yönünde). Orta çizgi waypoints; pist genişliği 8. */
export const RACE = {
  waypoints: [{ x: -68, z: -52 }, { x: -46, z: -52 }, { x: -46, z: -90 }, { x: -90, z: -90 }, { x: -90, z: -52 }],
  laps: 2,
  half: 4,
  outer: { minX: -94, maxX: -42, minZ: -94, maxZ: -48 },
  inner: { minX: -86, maxX: -50, minZ: -86, maxZ: -56 },
  /** Dış çitteki giriş boşluğu (güney kenar, z = outer.maxZ). */
  gapX: [-72, -64] as [number, number],
  /** Ağaç yerleştirilmeyen bölge (pist + etrafı). */
  zone: { minX: -100, maxX: -38, minZ: -100, maxZ: -42 },
  /** Başlangıç sıraları: x, z (4 bisiklet; oyuncu index 2). */
  slots: [{ x: -73.5, z: -54.6 }, { x: -72, z: -53.0 }, { x: -73.5, z: -51.4 }, { x: -72, z: -49.8 }],
  playerSlot: 2
};

/** Çit parçaları (eksen hizalı dikdörtgenler): hem çarpışma hem görsel. */
export const TRACK_FENCES: { cx: number; cz: number; w: number; d: number }[] = (() => {
  const o = RACE.outer, i = RACE.inner, t = 0.4;
  const out: { cx: number; cz: number; w: number; d: number }[] = [];
  const hline = (x1: number, x2: number, z: number) => out.push({ cx: (x1 + x2) / 2, cz: z, w: x2 - x1, d: t });
  const vline = (z1: number, z2: number, x: number) => out.push({ cx: x, cz: (z1 + z2) / 2, w: t, d: z2 - z1 });
  hline(o.minX, o.maxX, o.minZ); vline(o.minZ, o.maxZ, o.minX); vline(o.minZ, o.maxZ, o.maxX);
  hline(o.minX, RACE.gapX[0], o.maxZ); hline(RACE.gapX[1], o.maxX, o.maxZ);
  hline(i.minX, i.maxX, i.minZ); hline(i.minX, i.maxX, i.maxZ);
  vline(i.minZ, i.maxZ, i.minX); vline(i.minZ, i.maxZ, i.maxX);
  return out;
})();

export const TREES: { x: number; z: number }[] = (() => {
  const rnd = seededRandom(20260);
  const out: { x: number; z: number }[] = [];
  let guard = 0;
  while (out.length < 95 && guard++ < 4000) {
    const x = (rnd() - 0.5) * 205, z = (rnd() - 0.5) * 205;
    if (Math.abs(x) < SIDEWALK_OUTER + 3 || Math.abs(z) < SIDEWALK_OUTER + 3) continue;
    if (nearBuilding(x, z, 5)) continue;
    if (WALKWAYS.some(p => Math.abs(x - p.x) < p.w / 2 + 2 && Math.abs(z - p.z) < p.d / 2 + 2)) continue;
    if (Object.values(OUTDOOR).some(zone => Math.abs(zone.x - x) < zone.w / 2 + 2 && Math.abs(zone.z - z) < zone.d / 2 + 2)) continue;
    if ([...Object.values(TREASURES), ...GARDEN_PLOTS, ...CLEANUP_SPOTS].some(spot => Math.hypot(spot.x - x, spot.z - z) < 2.2)) continue;
    if (Math.abs(x - PLAYGROUND.x) < PLAYGROUND.w / 2 + 3 && Math.abs(z - PLAYGROUND.z) < PLAYGROUND.d / 2 + 3) continue;
    if (BENCHES.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue;
    if (x > RACE.zone.minX && x < RACE.zone.maxX && z > RACE.zone.minZ && z < RACE.zone.maxZ) continue;
    if (out.some(t => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
    out.push({ x, z });
  }
  return out;
})();

// Evin kapısının önü; kamera yol tarafında, karakter kapıya bakıyor.
export const SPAWN_TOWN = { x: BUILDINGS[2].exitX, z: BUILDINGS[2].exitZ, yaw: Math.PI };

/** Yaya geçidi ve çizgiler için trafik şeritleri. */
export const LANE_X = 3.3;

/* ------------------------------ ÜRÜNLER ------------------------------ */

export interface ProductDef { name: string; price: number; color: number; food: boolean }
export const PRODUCTS: ProductDef[] = [
  { name: 'Meyve suyu', price: 18, color: 0xe45b48, food: true },
  { name: 'Sandviç', price: 35, color: 0x4b9bda, food: true },
  { name: 'Çikolata', price: 22, color: 0xf0c34e, food: true },
  { name: 'Su', price: 10, color: 0x72b76a, food: true },
  { name: 'Defter', price: 28, color: 0x8d70c9, food: false },
  { name: 'Kalem seti', price: 25, color: 0xe6a14d, food: false },
  { name: 'Silgi', price: 8, color: 0x4bb8a2, food: false },
  { name: 'Bisküvi', price: 16, color: 0xe26d9c, food: true }
];

/* ------------------------------ İÇ MEKANLAR ------------------------------ */

export interface FurnitureDef {
  x: number; z: number; w: number; h: number; d: number;
  /** Tabanın yüksekliği. */
  y0?: number;
  color: number;
  collide?: boolean;
  /** true ise ışık yayar (ekran/lamba). */
  glow?: boolean;
  tex?: 'wood' | 'none';
}

export type ActionId =
  | 'exit' | 'buy' | 'checkout' | 'sleep' | 'study' | 'play' | 'board' | 'sport' | 'campus' | 'read' | 'science' | 'language' | 'canteen' | 'recess' | 'district';

export interface InteractDef {
  name: string;
  action: ActionId;
  /** Etkileşim noktası (oda merkezine göre). */
  x: number; z: number;
  reach: number;
  /** Verilirse mesafe bu dikdörtgenin kenarından ölçülür (mobilya). */
  rect?: { x: number; z: number; w: number; d: number };
  product?: string;
  destination?: CampusRoomId;
}

export interface RoomDef {
  id: InteriorId;
  /** Odanın dünya koordinatındaki merkezi (şehirden uzakta). */
  cx: number; cz: number;
  w: number; d: number;
  floor: 'wood' | 'tile' | 'court';
  wallColor: number;
  furniture: FurnitureDef[];
  interactions: InteractDef[];
  /** İlk açıklama mesajı. */
  welcome: string;
}

const shelfZ = (i: number) => -3.2 + i * 2.0;

function marketRoom(): RoomDef {
  const f: FurnitureDef[] = [];
  const it: InteractDef[] = [];
  const shelfX = [-4, 1];
  shelfX.forEach((sx, col) => {
    f.push({ x: sx, z: -0.5, w: 1.1, h: 1.35, d: 8, color: 0x765039, tex: 'wood' });
    for (let i = 0; i < 4; i++) {
      const p = PRODUCTS[col * 4 + i];
      f.push({ x: sx, z: shelfZ(i), y0: 1.35, w: 0.6, h: 0.75, d: 0.55, color: p.color, collide: false });
      f.push({ x: sx, z: shelfZ(i), y0: 1.35, w: 0.35, h: 0.2, d: 0.35, color: 0xffffff, collide: false });
      it.push({ name: p.name, action: 'buy', product: p.name, x: sx, z: shelfZ(i), reach: 1.9 });
    }
  });
  // Kasa
  f.push({ x: 6, z: -4, w: 2.8, h: 1.1, d: 1.3, color: 0x4a3327, tex: 'wood' });
  f.push({ x: 6, z: -4, y0: 1.1, w: 1.0, h: 0.3, d: 0.7, color: 0x29384d, collide: false });
  f.push({ x: 7.4, z: -4, y0: 1.1, w: 0.12, h: 0.7, d: 0.9, color: 0x4f9b72, collide: false, glow: true });
  // Buzdolabı
  f.push({ x: 7.8, z: 4, w: 1.2, h: 2.3, d: 1.4, color: 0xdfe8ee });
  it.push({ name: 'Kasa', action: 'checkout', x: 6, z: -4, reach: 1.5, rect: { x: 6, z: -4, w: 2.8, d: 1.3 } });
  it.push({ name: 'Çıkış', action: 'exit', x: 0, z: 6.9, reach: 2.2 });
  return {
    id: 'market', cx: 100, cz: 0, w: 18, d: 15, floor: 'tile', wallColor: 0xe5dfd2, furniture: f, interactions: it,
    welcome: 'Markete girdin. Raflardan ürün seç ve kasada ödeme yap.'
  };
}

function homeRoom(): RoomDef {
  const f: FurnitureDef[] = [
    // Yatak
    { x: -4, z: -5, w: 3.6, h: 0.6, d: 4.4, color: 0x765039, tex: 'wood' },
    { x: -4, z: -4.8, y0: 0.6, w: 3.4, h: 0.3, d: 3.8, color: 0xf4f0e7, collide: false },
    { x: -4, z: -7.05, y0: 0.6, w: 3.6, h: 0.95, d: 0.3, color: 0x8bb6df, collide: false },
    { x: -4.9, z: -6.2, y0: 0.9, w: 1.1, h: 0.18, d: 0.7, color: 0xffffff, collide: false },
    { x: -3.1, z: -6.2, y0: 0.9, w: 1.1, h: 0.18, d: 0.7, color: 0xffffff, collide: false },
    // Komodin + lamba
    { x: -6.7, z: -6.6, w: 0.9, h: 0.9, d: 0.9, color: 0x98633d, tex: 'wood' },
    { x: -6.7, z: -6.6, y0: 0.9, w: 0.35, h: 0.4, d: 0.35, color: 0xffd36a, collide: false, glow: true },
    // Çalışma masası + bilgisayar
    { x: 3, z: -6.2, w: 4.2, h: 0.8, d: 2.1, color: 0x98633d, tex: 'wood' },
    { x: 3, z: -6.9, y0: 0.8, w: 1.5, h: 0.95, d: 0.14, color: 0x202b3a, collide: false },
    { x: 3, z: -6.82, y0: 0.9, w: 1.3, h: 0.75, d: 0.04, color: 0x62b9d8, collide: false, glow: true },
    { x: 3, z: -6, y0: 0.8, w: 0.9, h: 0.06, d: 0.3, color: 0x39475a, collide: false },
    { x: 4.4, z: -6.2, y0: 0.8, w: 0.5, h: 0.12, d: 0.3, color: 0xe0bd55, collide: false },
    { x: 4.4, z: -6.2, y0: 0.92, w: 0.5, h: 0.12, d: 0.3, color: 0x5d91c8, collide: false },
    { x: 3, z: -4.6, w: 1.1, h: 0.55, d: 1.1, color: 0x54718a },
    { x: 3, z: -4.2, y0: 0.55, w: 1.1, h: 0.8, d: 0.15, color: 0x54718a, collide: false },
    // Kitaplık
    { x: -8.4, z: 1, w: 0.5, h: 2.2, d: 3.2, color: 0x765039, tex: 'wood' },
    // Salon: koltuk, TV, sehpa
    { x: 3, z: 2.6, w: 4, h: 0.55, d: 1.6, color: 0x477e9d },
    { x: 3, z: 1.95, y0: 0.55, w: 4, h: 0.75, d: 0.35, color: 0x477e9d, collide: false },
    { x: 3, z: 5.4, w: 3.4, h: 0.5, d: 0.8, color: 0x765039, tex: 'wood' },
    { x: 3, z: 5.45, y0: 0.5, w: 2.7, h: 1.5, d: 0.12, color: 0x252b36, collide: false },
    { x: 3, z: 5.38, y0: 0.62, w: 2.5, h: 1.26, d: 0.04, color: 0x65b9d6, collide: false, glow: true },
    { x: 5.6, z: 2.4, w: 1.2, h: 0.5, d: 1.2, color: 0x765039, tex: 'wood' },
    // Halı (çarpışmasız)
    { x: 3, z: 3.9, y0: 0.0, w: 5, h: 0.04, d: 3.4, color: 0xb86a58, collide: false }
  ];
  const it: InteractDef[] = [
    { name: 'Yatak', action: 'sleep', x: -4, z: -5, reach: 1.6, rect: { x: -4, z: -5, w: 3.6, d: 4.4 } },
    { name: 'Ders masası', action: 'study', x: 3, z: -6.2, reach: 1.7, rect: { x: 3, z: -6.2, w: 4.2, d: 2.1 } },
    { name: 'Oyun konsolu', action: 'play', x: 3, z: 5.4, reach: 1.7, rect: { x: 3, z: 5.4, w: 3.4, d: 0.8 } },
    districtStation('Evcil hayvan köşesi', 'petHome', -5.5, 2.5),
    { name: 'Çıkış', action: 'exit', x: 0, z: 6.9, reach: 2.2 }
  ];
  return {
    id: 'home', cx: 130, cz: 0, w: 18, d: 15, floor: 'wood', wallColor: 0xe8dcc8, furniture: f, interactions: it,
    welcome: 'Eve girdin. Yatağa, çalışma masasına veya oyun konsoluna yaklaş.'
  };
}

export const CAMPUS_DOORS: Record<CampusRoomId, { name: string; x: number; z: number; color: number }> = {
  library: { name: 'Kütüphane kapısı', x: -10.35, z: 0, color: 0x416d84 },
  scienceRoom: { name: 'Fen sınıfı kapısı', x: -10.35, z: -4.6, color: 0x3a7b68 },
  languageRoom: { name: 'Dil sınıfı kapısı', x: -10.35, z: 4.8, color: 0x705f9b },
  canteen: { name: 'Kantin kapısı', x: 10.35, z: 1.1, color: 0xc28143 },
  recess: { name: 'Teneffüs salonu kapısı', x: 10.35, z: 5.7, color: 0x4384a3 }
};

export function campusDoor(id: LocationId) {
  return Object.prototype.hasOwnProperty.call(CAMPUS_DOORS, id) ? CAMPUS_DOORS[id as CampusRoomId] : undefined;
}

function schoolRoom(): RoomDef {
  const f: FurnitureDef[] = [];
  for (const rz of [-3.5, 0.5, 4.5]) {
    for (const rx of [-6, -2, 2, 6]) {
      f.push({ x: rx, z: rz, w: 1.3, h: 0.78, d: 0.8, color: 0x98633d, tex: 'wood' });
      f.push({ x: rx, z: rz + 0.75, w: 0.5, h: 0.5, d: 0.5, color: 0x54718a });
    }
  }
  f.push({ x: 0, z: -8.15, y0: 1.0, w: 8.6, h: 2.3, d: 0.15, color: 0x2f6b54, collide: false });
  f.push({ x: 0, z: -8.07, y0: 0.85, w: 8.8, h: 0.12, d: 0.25, color: 0x98633d, collide: false });
  f.push({ x: -8, z: -6.6, w: 3, h: 0.9, d: 1.3, color: 0x765039, tex: 'wood' });
  f.push({ x: 9.6, z: -3, w: 0.6, h: 2.4, d: 5, color: 0x765039, tex: 'wood' });
  for (const door of Object.values(CAMPUS_DOORS)) {
    const side = Math.sign(door.x);
    f.push({ x: side * 10.75, z: door.z, w: 0.12, h: 2.65, d: 1.7, color: door.color, collide: false });
    f.push({ x: side * 10.66, z: door.z, y0: 1.62, w: 0.05, h: 0.53, d: 0.9, color: 0xbce2dc, collide: false });
  }
  const it: InteractDef[] = [
    { name: 'Akıllı tahta', action: 'board', x: 0, z: -8, reach: 3.0 },
    districtStation('Okul etkinlik panosu', 'calendar', 4.4, -7.1),
    districtStation('Kayıp eşya kutusu', 'lost', 9, -2.6),
    ...Object.entries(CAMPUS_DOORS).map(([id, door]): InteractDef => ({
      name: door.name, action: 'campus', x: door.x, z: door.z, reach: 2.1, destination: id as CampusRoomId
    })),
    { name: 'Çıkış', action: 'exit', x: 0, z: 7.9, reach: 2.2 }
  ];
  return {
    id: 'school', cx: 160, cz: 0, w: 22, d: 17, floor: 'tile', wallColor: 0xd9e0e5, furniture: f, interactions: it,
    welcome: 'Sınıf 5-A. Yan kapılardan fen ve dil sınıflarına, kütüphaneye, kantine ve teneffüs salonuna geçebilirsin.'
  };
}

/** Pota (spor salonu merkezine göre). Halka y=2.6, panya arka duvara yakın. */
export const HOOP = { x: 0, y: 2.6, z: -7.3, radius: 0.5, boardZ: -7.85, boardY0: 2.45, boardY1: 3.45, boardHalfW: 0.9 };
export const BALL_SPAWN = { x: 3, z: 2 };

function sportsRoom(): RoomDef {
  const f: FurnitureDef[] = [
    { x: 0, z: 0, y0: 0, w: 18, h: 0.04, d: 13, color: 0x8dbb83, collide: false },
    { x: 0, z: 0, y0: 0.04, w: 0.15, h: 0.02, d: 13, color: 0xffffff, collide: false },
    { x: -7, z: 5, w: 1.6, h: 0.7, d: 1.6, color: 0xd94f45 },
    { x: 7, z: 5, w: 1.6, h: 0.7, d: 1.6, color: 0x4c8fc5 },
    // Basket potası
    // Pota direği ve panya (pota halkası render tarafında çizilir: HOOP sabitleri)
    { x: 0, z: -8.1, w: 0.3, h: 3.6, d: 0.3, color: 0x394656 },
    { x: 0, z: HOOP.boardZ, y0: HOOP.boardY0, w: HOOP.boardHalfW * 2, h: HOOP.boardY1 - HOOP.boardY0, d: 0.1, color: 0xf7f7f7, collide: false }
  ];
  const it: InteractDef[] = [
    { name: 'Spor ekipmanları', action: 'sport', x: -7, z: 5, reach: 1.6, rect: { x: -7, z: 5, w: 1.6, d: 1.6 } },
    { name: 'Spor ekipmanları', action: 'sport', x: 7, z: 5, reach: 1.6, rect: { x: 7, z: 5, w: 1.6, d: 1.6 } },
    districtStation('Masa tenisi', 'tennis', 8.3, -2.5),
    districtStation('Okullar arası turnuva panosu', 'tournament', -8.1, -2.5),
    { name: 'Çıkış', action: 'exit', x: 0, z: 7.9, reach: 2.2 }
  ];
  return {
    id: 'sports', cx: 190, cz: 0, w: 22, d: 17, floor: 'court', wallColor: 0xc6d5c4, furniture: f, interactions: it,
    welcome: 'Spor salonuna girdin. Ekipmanlara yaklaşarak spor yap.'
  };
}

function libraryRoom(): RoomDef {
  const furniture: FurnitureDef[] = [];
  for (const x of [-4.7, 4.7]) {
    furniture.push({ x, z: -1.7, w: 0.9, d: 4.8, h: 2.1, color: 0x76513d, tex: 'wood' });
    for (let book = 0; book < 8; book++) {
      furniture.push({
        x: x - Math.sign(x) * 0.36, z: -3.6 + book * 0.5, y0: 1.3, w: 0.31, d: 0.22, h: 0.48,
        color: [0xc87457, 0x4e85aa, 0xdabb62, 0x6a9a79][book % 4], collide: false
      });
    }
  }
  furniture.push({ x: 0, z: -1.5, w: 3.6, d: 1.8, h: 0.78, color: 0x9c734e, tex: 'wood' });
  furniture.push({ x: 0, z: -1.4, y0: 0.78, w: 0.72, d: 0.48, h: 0.06, color: 0xffedbe, collide: false });
  return {
    id: 'library', cx: 260, cz: 0, w: 12, d: 10, floor: 'wood', wallColor: 0xbacfd1, furniture,
    interactions: [
      { name: 'Okuma masası', action: 'read', x: 0, z: -1.5, reach: 1.8, rect: { x: 0, z: -1.5, w: 3.6, d: 1.8 } },
      districtStation('Kayıp yıldız ayracı', 'lostItem', 3.7, -2.9),
      { name: 'Sınıfa dön', action: 'exit', x: 0, z: 4.4, reach: 2.2 }
    ],
    welcome: 'Kütüphaneye hoş geldin. Kısa öyküler için okuma masasına yaklaş.'
  };
}

const CAMPUS_BACK: InteractDef = { name: 'Sınıf 5-A’ya dön', action: 'exit', x: 0, z: 4.4, reach: 2.2 };

function subjectRoom(id: 'scienceRoom' | 'languageRoom'): RoomDef {
  const science = id === 'scienceRoom';
  const color = science ? 0x457d73 : 0x75659d;
  const furniture: FurnitureDef[] = [
    { x: 0, z: -4.65, y0: 1.05, w: 6.4, d: 0.12, h: 1.8, color, collide: false },
    { x: 0, z: -3.2, w: 3, d: 1.15, h: 0.88, color, tex: 'wood' },
    ...[-2.6, 2.4].map(x => ({ x, z: 0, w: 1.55, d: 0.85, h: 0.78, color: 0x936b4c, tex: 'wood' as const }))
  ];
  for (let i = -1; i <= 1; i++) {
    furniture.push({ x: i * 0.66, z: -3.16, y0: 0.88, w: 0.35, d: 0.35, h: science ? 0.52 : 0.16,
      color: [0xd99466, 0x79b4d5, 0xc2a1dc][i + 1], collide: false });
  }
  return {
    id, cx: science ? 284 : 309, cz: 0, w: 12, d: 10, floor: 'tile', wallColor: science ? 0xc1d9d1 : 0xe5dbea, furniture,
    interactions: [
      { name: science ? 'Deney tezgâhı' : 'Dil etkinlik masası', action: science ? 'science' : 'language',
        x: 0, z: -3.2, reach: 1.8, rect: { x: 0, z: -3.2, w: 3, d: 1.15 } },
      ...(science ? [districtStation('Okul robotik masası', 'robot', 4.8, -2.9)] : []),
      CAMPUS_BACK
    ],
    welcome: science ? 'Fen sınıfı. Deney tezgâhında bir gözlem yapabilirsin.' : 'Dil sınıfı. Masada Türkçe ve İngilizce oyunları var.'
  };
}

function canteenRoom(): RoomDef {
  return {
    id: 'canteen', cx: 334, cz: 0, w: 14, d: 10, floor: 'tile', wallColor: 0xf0dfbd,
    furniture: [
      { x: 0, z: -3.6, w: 6.3, d: 1.2, h: 1.05, color: 0xb67841, tex: 'wood' },
      { x: 0, z: -3.6, y0: 1.05, w: 1.08, d: 0.55, h: 0.4, color: 0x73ac95, collide: false },
      ...[-4.4, 4.4].map(x => ({ x, z: 1.4, w: 1.9, d: 1.5, h: 0.8, color: 0x936749, tex: 'wood' as const }))
    ],
    interactions: [
      { name: 'Kantin menüsü', action: 'canteen', x: 0, z: -3.6, reach: 1.8, rect: { x: 0, z: -3.6, w: 6.3, d: 1.2 } },
      CAMPUS_BACK
    ],
    welcome: 'Kantin. Tezgâha yaklaşarak yiyecek alabilirsin.'
  };
}

function recessRoom(): RoomDef {
  return {
    id: 'recess', cx: 361, cz: 0, w: 15, d: 10, floor: 'court', wallColor: 0xc1dce0,
    furniture: [
      { x: 0, z: -1, w: 6, d: 5.2, h: 0.03, color: 0x648eaa, collide: false },
      { x: 0, z: -3.55, w: 2.8, d: 0.9, h: 0.82, color: 0x45738b },
      ...[-1, 0, 1].map((x, i) => ({ x, z: -3.55, y0: 0.82, w: 0.35, d: 0.4, h: 0.32,
        color: [0xe06658, 0x63b493, 0xe5bd5c][i], collide: false }))
    ],
    interactions: [
      { name: 'Teneffüs oyun masası', action: 'recess', x: 0, z: -3.55, reach: 2.3, rect: { x: 0, z: -3.55, w: 2.8, d: 0.9 } },
      CAMPUS_BACK
    ],
    welcome: 'Teneffüs salonu. Ders aralarında oyun masasından arkadaşlarınla oynayabilirsin.'
  };
}

export const ROOMS: Record<InteriorId, RoomDef> = {
  ...districtRooms(),
  market: marketRoom(),
  home: homeRoom(),
  school: schoolRoom(),
  library: libraryRoom(),
  scienceRoom: subjectRoom('scienceRoom'),
  languageRoom: subjectRoom('languageRoom'),
  canteen: canteenRoom(),
  recess: recessRoom(),
  sports: sportsRoom(),
  club: {
    id: 'club', cx: 230, cz: 0, w: 12, d: 10, floor: 'wood', wallColor: 0xe8dabd,
    furniture: [
      { x: -4, z: -2.5, w: 2.8, d: 1, h: 1.6, color: 0x6d4c38, tex: 'wood' },
      { x: 4, z: -2.5, w: 2.8, d: 1.4, h: 0.8, color: 0x556f58 },
      { x: 0, z: -3, w: 1.8, d: 1.2, h: 0.8, color: 0x826047, tex: 'wood' },
      { x: 0, z: -3, w: 0.6, d: 0.6, h: 0.7, y0: 0.8, color: 0xe7ba56, collide: false }
    ],
    interactions: [{ name: 'Çıkış', action: 'exit', x: 0, z: 4.4, reach: 2.2 }],
    welcome: 'Kulüp evine hoş geldin! Üç yıldız toplayarak bu alanı açtın.'
  }
};

/** Odadan çıkış kapısının (duvardaki boşluk) dünya koordinatları. */
export function roomEntry(r: RoomDef): { x: number; z: number } {
  return { x: r.cx, z: r.cz + r.d / 2 - 1.8 };
}

/** Okul bahçesi çiti: batı, doğu ve güney kenarı (güneyde 5 birimlik geçit). */
export const FENCE_SEGMENTS: { x1: number; z1: number; x2: number; z2: number }[] = (() => {
  const p = PLAYGROUND;
  const x0 = p.x - p.w / 2 - 0.5, x1 = p.x + p.w / 2 + 0.5;
  const zN = p.z - p.d / 2 - 0.5, zS = p.z + p.d / 2 + 0.5;
  const gap = 2.5;
  return [
    { x1: x0, z1: zN, x2: x0, z2: zS },
    { x1: x1, z1: zN, x2: x1, z2: zS },
    { x1: x0, z1: zS, x2: p.x - gap, z2: zS },
    { x1: p.x + gap, z1: zS, x2: x1, z2: zS }
  ];
})();

/* ------------------------------ TRAFİK, GEÇİTLER, TABELALAR ------------------------------ */

export type SignalId = 'junctionNS' | 'junctionEW' | 'school';
/** Okul yaya geçidi: kuzey-güney yolu üzerinde, okulun doğu duvarının hizasında. */
export const SCHOOL_CROSSING_Z = -17;

export interface LaneDef {
  id: string;
  axis: 'x' | 'z';
  /** Şeridin sabit koordinatı (axis='z' ise x, axis='x' ise z). */
  fixed: number;
  dir: 1 | -1;
  /** En yüksek hız: yürüme 5.2 < koşu 9 < bisiklet 12 < araç. */
  speed: number;
  cars: number;
  /** Şerit boyunca dur çizgileri (aracın ÖN ucu bu konumu geçmemeli). */
  stops: { s: number; signal: SignalId }[];
}

export const LANES: LaneDef[] = [
  { id: 'ns+', axis: 'z', fixed: -LANE_X, dir: 1, speed: 14, cars: 4, stops: [{ s: SCHOOL_CROSSING_Z - 2, signal: 'school' }, { s: -9, signal: 'junctionNS' }] },
  { id: 'ns-', axis: 'z', fixed: LANE_X, dir: -1, speed: 15.5, cars: 4, stops: [{ s: 9, signal: 'junctionNS' }, { s: SCHOOL_CROSSING_Z + 2, signal: 'school' }] },
  { id: 'ew+', axis: 'x', fixed: LANE_X, dir: 1, speed: 13.5, cars: 2, stops: [{ s: -9, signal: 'junctionEW' }] },
  { id: 'ew-', axis: 'x', fixed: -LANE_X, dir: -1, speed: 14.5, cars: 2, stops: [{ s: 9, signal: 'junctionEW' }] }
];

/** Işık döngüleri (saniye). Kavşakta iki yönün arasında 2 sn "hepsi kırmızı". */
export const SIGNAL_CYCLES = {
  junction: { nsGreen: 11, yellow: 2, allRed: 2, ewGreen: 11, total: 28 },
  school: { green: 15, yellow: 2, red: 9, total: 26 }
};

/** Trafik ışığı direkleri: konum, baktığı yön (arabalara doğru) ve hangi ışığı gösterdiği. */
export const TRAFFIC_POLES: { x: number; z: number; face: 'N' | 'S' | 'E' | 'W'; signal: SignalId }[] = [
  { x: -7.4, z: -9.6, face: 'N', signal: 'junctionNS' },
  { x: 7.4, z: 9.6, face: 'S', signal: 'junctionNS' },
  { x: -9.6, z: 7.4, face: 'W', signal: 'junctionEW' },
  { x: 9.6, z: -7.4, face: 'E', signal: 'junctionEW' },
  { x: -7.4, z: SCHOOL_CROSSING_Z - 2.8, face: 'N', signal: 'school' },
  { x: 7.4, z: SCHOOL_CROSSING_Z + 2.8, face: 'S', signal: 'school' }
];
/** Okul geçidindeki yaya ışıkları (kırmızı/yeşil adam). */
export const PED_POLES: { x: number; z: number; face: 'E' | 'W' }[] = [
  { x: -7.4, z: SCHOOL_CROSSING_Z - 1.6, face: 'E' },
  { x: 7.4, z: SCHOOL_CROSSING_Z + 1.6, face: 'W' }
];

export type SignKind = 'speed30' | 'school' | 'crossing' | 'slow' | 'bike' | 'stop';
/** Tabelalar: yönü "face" = tabelanın baktığı yön (sürücüye bakar). */
export const SIGNS: { x: number; z: number; kind: SignKind; face: 'N' | 'S' | 'E' | 'W' }[] = [
  { x: -7.4, z: -30, kind: 'speed30', face: 'N' },
  { x: -7.4, z: -24.5, kind: 'school', face: 'N' },
  { x: -7.4, z: SCHOOL_CROSSING_Z - 1.0, kind: 'crossing', face: 'N' },
  { x: 7.4, z: SCHOOL_CROSSING_Z + 1.0, kind: 'crossing', face: 'S' },
  { x: 7.4, z: -12.2, kind: 'school', face: 'S' },
  { x: 7.4, z: -10.6, kind: 'speed30', face: 'S' },
  { x: -12.2, z: 7.4, kind: 'crossing', face: 'W' },
  { x: 12.2, z: -7.4, kind: 'crossing', face: 'E' },
  { x: -60, z: -45.4, kind: 'bike', face: 'S' }
];

/** Yol üstü yazılar (yavaş / okul). */
export const ROAD_TEXTS: { x: number; z: number; text: string; dir: 1 | -1 }[] = [
  { x: -LANE_X, z: -36, text: 'YAVAŞ', dir: 1 },
  { x: -LANE_X, z: -28, text: 'OKUL', dir: 1 },
  { x: LANE_X, z: -12, text: 'OKUL', dir: -1 }
];

/* ------------------------------ NPC'LER ------------------------------ */

export interface Look {
  shirt: number; pants: number; hair: number; skin: number;
  gender: 'boy' | 'girl'; accessory: string; style: 'tshirt' | 'hoodie' | 'uniform' | 'dress';
}
export interface NpcDef {
  id: string; name: string; role: string;
  loc: LocationId;
  /** Şehirde dünya, iç mekanda oda merkezine göre koordinat. */
  x: number; z: number;
  /** Bakış yönü (model yaw'ı): 0 = +z, π = -z, π/2 = +x. */
  facing: number;
  mode: 'stand' | 'sit' | 'walk';
  /** Yürüyen NPC için gidiş-dönüş noktaları (dünya/oda göreli, x,z). */
  path?: [number, number][];
  speed?: number;
  /** Oturulan yüzeyin üst yüksekliği (sit için). */
  seatTop?: number;
  look: Look;
  lines: string[];
  tip?: string;
}

const L = (shirt: number, pants: number, hair: number, skin: number, gender: 'boy' | 'girl', accessory = 'none', style: Look['style'] = 'tshirt'): Look =>
  ({ shirt, pants, hair, skin, gender, accessory, style });

export const NPCS: NpcDef[] = [
  // Ev
  { id: 'anne', name: 'Anne', role: 'Anne', loc: 'home', x: -1, z: -1, facing: 0, mode: 'stand',
    look: L(0xc85f83, 0x4b4f68, 0x6b3f2b, 0xe9be98, 'girl', 'none', 'dress'),
    lines: ['Bugün okul nasıldı canım?', 'Çorba ocakta, soğutmadan ye.', 'Ev ödevlerini erteleme, sonra yorulursun.'], tip: 'Market görevleri için ürün adlarını aklında tut.' },
  { id: 'baba', name: 'Baba', role: 'Baba', loc: 'home', x: 6.5, z: -1, facing: Math.PI, mode: 'stand',
    look: L(0x3f6c8c, 0x2c3340, 0x2a2420, 0xd9ab84, 'boy', 'glasses', 'hoodie'),
    lines: ['Hafta sonu bisiklet yarışı var, hazır mısın?', 'Spor yapmak hem sağlık hem moral.', 'Para kazanmak için emek vermek gerekir.'], tip: 'Yarışta köşelerde yavaşla, çite çarpmak zaman kaybettirir.' },
  // Okul
  { id: 'ogretmen', name: 'Ayşe Öğretmen', role: 'Öğretmen', loc: 'school', x: 0, z: -5.6, facing: 0, mode: 'stand',
    look: L(0x4a8a65, 0x2e3a2f, 0x3b2a22, 0xe6b78f, 'girl', 'glasses', 'uniform'),
    lines: ['Günaydın çocuklar! Defterleri açalım.', 'Merak eden öğrenci en çok öğrenen öğrencidir.'], tip: 'Her gün yeni bir soru soruyorum, cevaplarsan ödül var.' },
  { id: 'zeynep', name: 'Zeynep', role: 'Öğrenci', loc: 'school', x: -6, z: 1.25, facing: Math.PI, mode: 'sit', seatTop: 0.5,
    look: L(0xd96a88, 0x3a4560, 0x4a2f22, 0xe8bc95, 'girl', 'bow'),
    lines: ['Teneffüste basketbol oynayalım mı?', 'Matematik sınavına çok çalıştım.'] },
  { id: 'mert', name: 'Mert', role: 'Öğrenci', loc: 'school', x: 2, z: -2.75, facing: Math.PI, mode: 'sit', seatTop: 0.5,
    look: L(0x477e9d, 0x2b3445, 0x1b1815, 0xd6a47c, 'boy', 'cap'),
    lines: ['Bisiklet yarışına katıldın mı? Çok eğlenceli!', 'Ben hep arka sırada otururum.'] },
  { id: 'elif', name: 'Elif', role: 'Öğrenci', loc: 'school', x: 6, z: 1.25, facing: Math.PI, mode: 'sit', seatTop: 0.5,
    look: L(0x8d70c9, 0x353a50, 0xd6a64c, 0xf0c8a4, 'girl', 'glasses'),
    lines: ['Kitap okumayı çok severim.', 'Öğretmenimiz bugün soru soracak, dikkat et!'] },
  { id: 'baran', name: 'Baran', role: 'Öğrenci', loc: 'school', x: -2, z: 5.25, facing: Math.PI, mode: 'sit', seatTop: 0.5,
    look: L(0xe0a33d, 0x30384a, 0x5a3a2a, 0xc99870, 'boy', 'none', 'hoodie'),
    lines: ['Ben futbolu basketboldan çok severim.', 'Ders zili çalmadan koşarak gelmişim!'] },
  // Spor salonu
  { id: 'antrenor', name: 'Antrenör Cem', role: 'Antrenör', loc: 'sports', x: -5, z: 2, facing: Math.PI / 2, mode: 'stand',
    look: L(0x3d8c73, 0x253d3a, 0x211c18, 0xd2a176, 'boy', 'cap', 'hoodie'),
    lines: ['Topu al, potaya dön ve E ile at!', 'Güzel atış! Potaya bakarak at, tutturursun.'], tip: 'Potaya yaklaştıkça atış daha kolay olur.' },
  { id: 'efe', name: 'Efe', role: 'Öğrenci', loc: 'sports', x: 6, z: -2, facing: Math.PI, mode: 'stand',
    look: L(0xd94f45, 0x2c3340, 0x3c2b20, 0xe0b18a, 'boy', 'none'),
    lines: ['Ben her gün on şut atarım.', 'Pota biraz yüksek ama alışırsın.'] },
  // Market
  { id: 'kasiyer', name: 'Kasiyer Ece', role: 'Kasiyer', loc: 'market', x: 6, z: -5.5, facing: 0, mode: 'stand',
    look: L(0x356b49, 0x2c3340, 0x3b2a22, 0xe6b78f, 'girl', 'none', 'uniform'),
    lines: ['Hoş geldin! Ürünleri sepete ekleyip kasada öde.', 'Bugün meyve suyu indirimde.'], tip: 'Anne ve Baba bazen belirli ürünler ister.' },
  { id: 'nuray', name: 'Nuray Teyze', role: 'Müşteri', loc: 'market', x: 3, z: 1, facing: Math.PI, mode: 'stand',
    look: L(0x9a5a7e, 0x4b4f68, 0xb9b9b9, 0xe4b690, 'girl', 'none', 'dress'),
    lines: ['Bu marketin ürünleri hep taze.', 'Alışverişte listeyi unutma evladım.'] },
  // Şehir
  { id: 'ayse', name: 'Komşu Ayşe', role: 'Şehir sakini', loc: 'town', x: -7.4, z: 12, facing: 0, mode: 'walk',
    path: [[-7.4, 12], [-7.4, 62]], speed: 1.7,
    look: L(0x6d8eaa, 0x38455a, 0x2e2018, 0xe3b48c, 'girl', 'none'),
    lines: ['Yaya geçitlerinden karşıya geçmeyi unutma.', 'Hava ne güzel, yürüyüş yapıyorum.'] },
  { id: 'veli', name: 'Postacı Veli', role: 'Postacı', loc: 'town', x: 12, z: 7.4, facing: Math.PI / 2, mode: 'walk',
    path: [[12, 7.4], [72, 7.4]], speed: 2.0,
    look: L(0xe0b43d, 0x2f3b4d, 0x2a2420, 0xd5a27a, 'boy', 'cap'),
    lines: ['Bugün çok mektup var!', 'Okul geçidinde ışık yeşilken geçme, kırmızıyken geç.'] },
  { id: 'deniz', name: 'Deniz', role: 'Öğrenci', loc: 'town', x: -24.5, z: -11.9, facing: Math.PI / 2, mode: 'walk',
    path: [[-24.5, -11.9], [-21.2, -11.9]], speed: 1.4,
    look: L(0xf08a4b, 0x2f3b4d, 0x1f1a16, 0xe7bc96, 'boy', 'none'),
    lines: ['Teneffüste burada koşuyoruz!', 'Okul avlusu çok güzel değil mi?'] },
  { id: 'murat', name: 'Trafik Polisi Murat', role: 'Trafik polisi', loc: 'town', x: -7.4, z: -14.6, facing: Math.PI / 2, mode: 'stand',
    look: L(0x2f4f86, 0x202a3c, 0x1c1814, 0xd5a27a, 'boy', 'cap'),
    lines: ['Okul geçidinde kırmızı ışık yanınca karşıya geç.', 'Araçlar bizden hızlıdır, yola çıkmadan önce bak.'], tip: 'Yaya ışığı yeşil olunca araçlar durur.' },
  { id: 'hasan', name: 'Hasan Amca', role: 'Şehir sakini', loc: 'town', x: 11, z: 10.5, facing: Math.PI, mode: 'sit', seatTop: 0.54,
    look: L(0x7a6a58, 0x3b3f4a, 0xcfcfcf, 0xdcae88, 'boy', 'none'),
    lines: ['Bu bankta otururum, enerjin azalınca sen de dinlen.', 'Eskiden bu şehir çok daha küçüktü.'], tip: 'Bankta oturunca enerjin azar azar dolar.' },
  { id: 'kaan', name: 'Kaan', role: 'Yarışçı', loc: 'town', x: -57, z: -44.5, facing: Math.PI, mode: 'stand',
    look: L(0xc47b3b, 0x2c3340, 0x2a2018, 0xdfb089, 'boy', 'headphones', 'hoodie'),
    lines: ['Ben pistin rekortmeniyim!', 'Yarışta köşelerde yavaşlayanlar kaybeder.'] },
  { id: 'selin', name: 'Yarış Görevlisi Selin', role: 'Yarış görevlisi', loc: 'town', x: -61, z: -44.8, facing: Math.PI, mode: 'stand',
    look: L(0xe4a83e, 0x2c3340, 0x3b2a22, 0xe6b78f, 'girl', 'cap', 'uniform'),
    lines: ['Yarış pistine hoş geldin! Kendi bisikletinle gelmelisin.'], tip: 'Bisikletine bin, sonra benimle konuş.' }
];
