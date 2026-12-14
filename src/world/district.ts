import type { FurnitureDef, InteractDef, RoomDef } from './layout';

export type DistrictRoomId = 'cityLibrary' | 'scienceCenter' | 'toyShop' | 'iceCream' | 'bakery' | 'bowlingHall' | 'careCenter' | 'hideout';
type DistrictDoor = {
  id: DistrictRoomId; sign: string; name: string; x: number; z: number; w: number; d: number; h: number;
  color: number; accent: number; door: -1 | 1; side?: boolean;
};
export const DISTRICTS: DistrictDoor[] = [
  { id: 'cityLibrary', sign: 'KÜTÜPHANE', name: 'Şehir kütüphanesi', x: -20, z: -40, w: 10, d: 14, side: true, h: 5, color: 0xdcc79f, accent: 0x4f6c96, door: 1 },
  { id: 'scienceCenter', sign: 'BİLİM MERKEZİ', name: 'Bilim merkezi', x: 21, z: -36, w: 12, d: 16, side: true, h: 6, color: 0xc1dce0, accent: 0x427e86, door: -1 },
  { id: 'toyShop', sign: 'OYUNCAKÇI', name: 'Oyuncakçı', x: -42, z: 17, w: 10, d: 8, h: 4, color: 0xefccbd, accent: 0xaa5e82, door: -1 },
  { id: 'iceCream', sign: 'DONDURMACI', name: 'Dondurmacı', x: -18, z: 40, w: 8, d: 10, side: true, h: 4, color: 0xe8d3eb, accent: 0x8e72aa, door: 1 },
  { id: 'bakery', sign: 'PASTANE', name: 'Pastane', x: 43, z: -18, w: 10, d: 8, h: 4, color: 0xe7c2a2, accent: 0x9b6346, door: 1 },
  { id: 'bowlingHall', sign: 'BOWLİNG', name: 'Bowling salonu', x: 52, z: 22, w: 14, d: 12, h: 5, color: 0xbfd1e3, accent: 0x4e6091, door: -1 },
  { id: 'careCenter', sign: 'HAYVAN BAKIMI', name: 'Hayvan bakım merkezi', x: 20, z: 57, w: 12, d: 14, side: true, h: 4.8, color: 0xe9e2ba, accent: 0x658358, door: -1 },
  { id: 'hideout', sign: 'GÖZLEM EVİ', name: 'Gizli gözlem evi', x: -110, z: 27, w: 10, d: 8, h: 4, color: 0xb3c5ad, accent: 0x4c7566, door: -1 }
];

export const DISTRICT_NAMES = Object.fromEntries(DISTRICTS.map(district => [district.id, district.name])) as Record<DistrictRoomId, string>;
export const OUTDOOR = {
  park: { name: 'Çınar Parkı', x: -47, z: 36, w: 34, d: 28, color: 0x82ad59 },
  fair: { name: 'Lunapark', x: -59, z: 82, w: 38, d: 28, color: 0xe2b89b },
  zoo: { name: 'Hayvanat bahçesi', x: 43, z: 79, w: 38, d: 26, color: 0xcfbd86 },
  football: { name: 'Futbol sahası', x: 65, z: -51, w: 33, d: 23, color: 0x4e9c61 },
  outdoorBasket: { name: 'Açık basketbol sahası', x: 28, z: -58, w: 25, d: 20, color: 0xb78467 },
  track: { name: 'Koşu ve parkur', x: -68, z: -24, w: 33, d: 21, color: 0xb77e64 }
} as const;
export type DistrictZoneId = keyof typeof OUTDOOR;
export const OUTDOOR_IDS = Object.keys(OUTDOOR) as DistrictZoneId[];

export const TREASURES = {
  leaf: { name: 'Yaprak rozeti', x: -58, z: 33, clue: 'Çınar Parkı’nın batı tarafındaki çiçekliği ara.' },
  ticket: { name: 'Altın lunapark bileti', x: -72, z: 85, clue: 'Lunaparkta dönme dolabın batı tarafına bak.' },
  shell: { name: 'Göl kabuğu', x: 32, z: 87, clue: 'Hayvanat bahçesinin güneybatı köşesindeki suya bak.' },
  comet: { name: 'Kuyruklu yıldız taşı', x: -103, z: 28, clue: 'Şehrin en batısında, gizli gözlem evinin yakınında.' }
} as const;
export type TreasureId = keyof typeof TREASURES;
export const TREASURE_IDS = Object.keys(TREASURES) as TreasureId[];
export const GARDEN_PLOTS = [{ x: -53, z: 41 }, { x: -49, z: 41 }, { x: -45, z: 41 }] as const;
export const CLEANUP_SPOTS = [{ x: -43, z: 31 }, { x: -55, z: 38 }, { x: -40, z: 43 }] as const;
export const BUS_STOPS = [
  { name: 'Okul önü', x: -12, z: -9.7 },
  { name: 'Mağazalar', x: 55, z: 9.5 },
  { name: 'Çınar Parkı', x: -36, z: 23 }
] as const;

export const TOWN_STATIONS = [
  { name: 'Futbol penaltıları', x: 65, z: -43, key: 'football' },
  { name: 'Açık saha şutları', x: 28, z: -51.5, key: 'hoops' },
  { name: 'Koşu yarışı', x: -74, z: -18, key: 'run' },
  { name: 'Engel parkuru', x: -62, z: -18, key: 'obstacle' },
  { name: 'Zıplama parkuru', x: -68, z: -29, key: 'jump' },
  { name: 'Saklambaç', x: -48, z: 29, key: 'hide' },
  { name: 'Yakalamaca', x: -37, z: 38, key: 'tag' },
  { name: 'Parkta hayvanları besle', x: -55, z: 28, key: 'feed' },
  { name: 'Hayvanları gözlemle', x: 43, z: 74, key: 'animals' },
  { name: 'Dönme dolaba bin', x: -58, z: 76, key: 'wheel' },
  { name: 'Hazine avı ipuçları', x: -62, z: 26, key: 'hunt' },
  { name: 'Geri dönüşüm kutuları', x: -38, z: 30, key: 'recycle' },
  { name: 'Festival alanı', x: -44, z: 34, key: 'calendar' }
] as const;

export const OUTDOOR_SOLIDS = [
  { x: -57, z: 36, w: 0.7, d: 0.7, h: 3.7, color: 0x92684d },
  { x: -45, z: 46, w: 0.7, d: 0.7, h: 3.7, color: 0x92684d },
  { x: 65, z: -61.5, w: 7, d: 0.35, h: 2.3, color: 0xf3eee0 },
  { x: 28, z: -67, w: 0.45, d: 0.45, h: 3.1, color: 0x38546b },
  { x: -62, z: 81, w: 0.65, d: 1.05, h: 4.5, color: 0x607c9a },
  { x: -54, z: 81, w: 0.65, d: 1.05, h: 4.5, color: 0x607c9a }
] as const;

export function districtStation(name: string, product: string, x: number, z: number, reach = 2.2): InteractDef {
  return { name, action: 'district', product, x, z, reach };
}

export function districtRooms(): Record<DistrictRoomId, RoomDef> {
  const actions: Record<DistrictRoomId, [string, string][]> = {
    cityLibrary: [['Şehirde okuma masası', 'cityRead'], ['Keşif arşivi', 'hunt']],
    scienceCenter: [['Deney sergisi', 'scienceShow'], ['Robotik ve kodlama laboratuvarı', 'robot']],
    toyShop: [['Oyuncak rafları', 'toys'], ['Oyun masası', 'memory']],
    iceCream: [['Dondurma menüsü', 'iceCream']],
    bakery: [['Pastane menüsü', 'bakery']],
    bowlingHall: [['Bowling kulvarı', 'bowling'], ['Kulüpler arası puan tablosu', 'tournament']],
    careCenter: [['Sahiplendirme ve bakım', 'pet'], ['Hayvan bakım bilgileri', 'animals']],
    hideout: [['Gözlemci hatırası', 'keepsake'], ['Gizli bölge defteri', 'hunt']]
  };

  return Object.fromEntries(DISTRICTS.map((district, index) => {
    const w = 14, d = 12;
    const definitions = actions[district.id];
    const furniture: FurnitureDef[] = [
      { x: -5.8, z: -2.2, w: 0.75, d: 4.5, h: 2, color: district.accent },
      { x: 5.8, z: -2.2, w: 0.75, d: 4.5, h: 2, color: district.accent },
      { x: 0, z: -5.8, y0: 1.2, w: 4, d: 0.12, h: 1.25, color: district.accent, glow: true, collide: false }
    ];
    const interactions = definitions.map(([name, action], i) => {
      const x = definitions.length === 1 ? 0 : i ? 2.5 : -2.5;
      furniture.push({ x, z: -2.6, w: 2.4, d: 1.25, h: 0.82, color: district.accent, tex: 'wood' });
      for (let j = -1; j <= 1; j++) furniture.push({ x: x + j * 0.57, z: -2.62, y0: 0.82,
        w: 0.34, d: 0.41, h: 0.28 + Math.abs(j) * 0.15, color: [0xf0ad70, 0x75c1cb, 0xd9cb73][j + 1], collide: false });
      return { ...districtStation(name, action, x, -2.6, 1.8), rect: { x, z: -2.6, w: 2.4, d: 1.25 } };
    });
    const room: RoomDef = {
      id: district.id, cx: 394 + index * 31, cz: 0, w, d, floor: index % 2 === 0 ? 'tile' : 'wood',
      wallColor: district.color, furniture,
      interactions: [...interactions, { name: 'Şehre dön', action: 'exit', x: 0, z: 5.4, reach: 2.2 }],
      welcome: district.name + ' açıldı. Etkinlik için tezgâha yaklaş.'
    };
    return [district.id, room];
  })) as Record<DistrictRoomId, RoomDef>;
}
