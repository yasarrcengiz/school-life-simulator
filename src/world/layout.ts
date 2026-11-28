/**
 * Dünya düzeni: yalnızca veri (three.js yok). Hem 3B sahneyi kuran kod hem de
 * çarpışma/erişilebilirlik testleri aynı veriyi kullanır.
 */

export type LocationId = 'town' | 'market' | 'home' | 'school' | 'sports';
export type InteriorId = Exclude<LocationId, 'town'>;

export const TOWN_BOUND = 105;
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
  /** Kapının baktığı yön: +1 = +z (güney), -1 = -z (kuzey). */
  door: 1 | -1;
  /** Kapının hemen önündeki etkileşim noktası. */
  doorX: number; doorZ: number;
  /** Binadan çıkınca karakterin doğacağı nokta. */
  exitX: number; exitZ: number;
}

function building(
  id: InteriorId, label: string, doorName: string,
  x: number, z: number, w: number, d: number, h: number,
  wall: BuildingDef['wall'], wallColor: number, roofColor: number, signColor: number, door: 1 | -1
): BuildingDef {
  const face = z + door * (d / 2);
  return {
    id, label, doorName, x, z, w, d, h, wall, wallColor, roofColor, signColor, door,
    doorX: x, doorZ: face + door * 1.1,
    exitX: x, exitZ: face + door * 2.6
  };
}

export const BUILDINGS: BuildingDef[] = [
  building('school', 'OKUL', 'Okul kapısı', -15, -19, 17, 12, 7, 'brick', 0xe8d6b5, 0x3e6f9e, 0x244e78, 1),
  building('market', 'MARKET', 'Market kapısı', 17, -13, 12, 10, 5, 'plaster', 0xe6c49b, 0x9a5547, 0x356b49, 1),
  building('home', 'AİLE EVİ', 'Ev kapısı', -18, 20, 12, 11, 5, 'plaster', 0xe8d8c0, 0x9d5144, 0x7b4b35, -1),
  building('sports', 'SPOR ALANI', 'Spor alanı kapısı', 20, 23, 12, 10, 5, 'stone', 0xb6c9d9, 0x526f91, 0x426c91, -1)
];

/** Yol/kaldırım şeritleri (yarı genişlikler); ağaç yerleşimi için. */
export const ROAD_HALF = 6.5;
export const SIDEWALK_OUTER = 8.2;

export interface Rect { x: number; z: number; w: number; d: number }

/** Çocuk oyun alanı (okulun önü) ve çitleri. */
export const PLAYGROUND: Rect = { x: -15, z: -5.2, w: 18, d: 8 };

export const BENCHES: { x: number; z: number }[] = [
  { x: 11, z: 10.5 }, { x: 16, z: 10.5 }, { x: 21, z: 10.5 }, { x: 26, z: 10.5 },
  { x: -11, z: -10.5 }, { x: -30, z: 10.5 }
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

export const TREES: { x: number; z: number }[] = (() => {
  const rnd = seededRandom(20260);
  const out: { x: number; z: number }[] = [];
  let guard = 0;
  while (out.length < 95 && guard++ < 4000) {
    const x = (rnd() - 0.5) * 205, z = (rnd() - 0.5) * 205;
    if (Math.abs(x) < SIDEWALK_OUTER + 3 || Math.abs(z) < SIDEWALK_OUTER + 3) continue;
    if (nearBuilding(x, z, 5)) continue;
    if (Math.abs(x - PLAYGROUND.x) < PLAYGROUND.w / 2 + 3 && Math.abs(z - PLAYGROUND.z) < PLAYGROUND.d / 2 + 3) continue;
    if (BENCHES.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue;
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
  | 'exit' | 'buy' | 'checkout' | 'sleep' | 'study' | 'play' | 'board' | 'sport';

export interface InteractDef {
  name: string;
  action: ActionId;
  /** Etkileşim noktası (oda merkezine göre). */
  x: number; z: number;
  reach: number;
  /** Verilirse mesafe bu dikdörtgenin kenarından ölçülür (mobilya). */
  rect?: { x: number; z: number; w: number; d: number };
  product?: string;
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
    { name: 'Çıkış', action: 'exit', x: 0, z: 6.9, reach: 2.2 }
  ];
  return {
    id: 'home', cx: 130, cz: 0, w: 18, d: 15, floor: 'wood', wallColor: 0xe8dcc8, furniture: f, interactions: it,
    welcome: 'Eve girdin. Yatağa, çalışma masasına veya oyun konsoluna yaklaş.'
  };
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
  const it: InteractDef[] = [
    { name: 'Sınıf panosu', action: 'board', x: 0, z: -8, reach: 3.0 },
    { name: 'Çıkış', action: 'exit', x: 0, z: 7.9, reach: 2.2 }
  ];
  return {
    id: 'school', cx: 160, cz: 0, w: 22, d: 17, floor: 'tile', wallColor: 0xd9e0e5, furniture: f, interactions: it,
    welcome: 'Okula girdin. Sınıf sıralarını ve ders panosunu keşfet.'
  };
}

function sportsRoom(): RoomDef {
  const f: FurnitureDef[] = [
    { x: 0, z: 0, y0: 0, w: 18, h: 0.04, d: 13, color: 0x8dbb83, collide: false },
    { x: 0, z: 0, y0: 0.04, w: 0.15, h: 0.02, d: 13, color: 0xffffff, collide: false },
    { x: 0, z: -8.15, y0: 1.2, w: 5, h: 2.2, d: 0.15, color: 0xece8d9, collide: false },
    { x: -7, z: 5, w: 1.6, h: 0.7, d: 1.6, color: 0xd94f45 },
    { x: 7, z: 5, w: 1.6, h: 0.7, d: 1.6, color: 0x4c8fc5 },
    // Basket potası
    { x: 0, z: -7, w: 0.25, h: 3, d: 0.25, color: 0x394656 },
    { x: 0, z: -7.6, y0: 2.6, w: 1.8, h: 1.1, d: 0.1, color: 0xf7f7f7, collide: false },
    { x: 0, z: -7.2, y0: 2.5, w: 0.7, h: 0.07, d: 0.7, color: 0xe5702f, collide: false }
  ];
  const it: InteractDef[] = [
    { name: 'Spor ekipmanları', action: 'sport', x: -7, z: 5, reach: 1.6, rect: { x: -7, z: 5, w: 1.6, d: 1.6 } },
    { name: 'Spor ekipmanları', action: 'sport', x: 7, z: 5, reach: 1.6, rect: { x: 7, z: 5, w: 1.6, d: 1.6 } },
    { name: 'Çıkış', action: 'exit', x: 0, z: 7.9, reach: 2.2 }
  ];
  return {
    id: 'sports', cx: 190, cz: 0, w: 22, d: 17, floor: 'court', wallColor: 0xc6d5c4, furniture: f, interactions: it,
    welcome: 'Spor salonuna girdin. Ekipmanlara yaklaşarak spor yap.'
  };
}

export const ROOMS: Record<InteriorId, RoomDef> = {
  market: marketRoom(),
  home: homeRoom(),
  school: schoolRoom(),
  sports: sportsRoom()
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
