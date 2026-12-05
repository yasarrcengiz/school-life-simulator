import { ARCADE, ARCADE_IDS } from './arcade';
import type { ArcadeRecords } from './arcade';
import { DISTRICTS, OUTDOOR_IDS, TREASURE_IDS } from '../world/district';
import type { TreasureId } from '../world/district';

export const SEASONS = {
  spring: { name: 'İlkbahar', grass: 0x79b060, leaves: 0x63a85a },
  summer: { name: 'Yaz', grass: 0x719d51, leaves: 0x458d53 },
  autumn: { name: 'Sonbahar', grass: 0xad9a60, leaves: 0xc6813e },
  winter: { name: 'Kış', grass: 0xd1e1e6, leaves: 0x94a9af }
} as const;
export type Season = keyof typeof SEASONS;
export type Weather = 'clear' | 'rain' | 'snow';
export const WEATHER_LABELS = { clear: 'Açık', rain: 'Yağmurlu', snow: 'Karlı' } as const;
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'] as const;
export function climate(day: number, minute: number): { season: Season; weather: Weather } {
  const season = SEASON_ORDER[Math.floor(day / 7) % SEASON_ORDER.length];
  const block = (day + Math.floor(minute / 180)) % 5;
  return { season, weather: season === 'winter' ? block < 3 ? 'snow' : 'clear' : block === 3 ? 'rain' : 'clear' };
}

export const EVENT_CYCLE = 14;
export const EVENTS = {
  fairDay: { day: 0, name: 'Okul festivali', kind: 'visit', hint: 'Çınar Parkı’nda festival alanını, lunaparkı ve oyuncakçıyı ziyaret et.', targets: ['park', 'fair', 'toyShop'] },
  talent: { day: 1, name: 'Yetenek yarışması', kind: 'rhythm', hint: 'Sahnedeki ses sırasını doğru tekrar et.' },
  dance: { day: 2, name: 'Müzik ve dans', kind: 'rhythm', hint: 'Dans adımlarının sırasını takip et.' },
  art: { day: 3, name: 'Resim yarışması', kind: 'art', hint: 'Renklerle özgün bir piksel resmi yap.' },
  scienceFair: { day: 4, name: 'Bilim fuarı', kind: 'science', hint: 'Bir fen deneyi yapıp gözlem panosunu tamamla.' },
  robotics: { day: 5, name: 'Robot yarışması', kind: 'robot', hint: 'Robotu engellerden kaçırarak hedefe götür.' },
  birthday: { day: 6, name: 'Doğum günü kutlaması', kind: 'visit', hint: 'Pastaneye ve oyuncakçıya uğra, sonra kutlamaya katıl.', targets: ['bakery', 'toyShop'] },
  april: { day: 7, name: '23 Nisan gösterisi', kind: 'rhythm', hint: 'Çocuk bayramı gösterisinin ritmini tamamla.' },
  report: { day: 8, name: 'Karne günü', kind: 'report', hint: 'Derslerin, arkadaşlıkların ve spor başarıların karnede görünür.' },
  trip: { day: 9, name: 'Okul gezisi', kind: 'visit', hint: 'Hayvanat bahçesini, bilim merkezini ve şehir kütüphanesini gez.', targets: ['zoo', 'scienceCenter', 'cityLibrary'] },
  picnic: { day: 10, name: 'Piknik', kind: 'visit', hint: 'Parkı, pastaneyi ve dondurmacıyı ziyaret et.', targets: ['park', 'bakery', 'iceCream'] },
  seasonal: { day: 11, name: 'Mevsim festivali', kind: 'art', hint: 'İçinde bulunduğun mevsimi renklerle çiz.' }
} as const;
export type EventId = keyof typeof EVENTS;
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];
export const eventAvailable = (id: EventId, day: number): boolean => day % EVENT_CYCLE === EVENTS[id].day;
export const eventCycle = (day: number): number => Math.floor(day / EVENT_CYCLE);

export type Pet = 'cat' | 'dog';
export const PET_NAMES: Record<Pet, string> = { cat: 'Kedi', dog: 'Köpek' };
export const PLANTS = { flower: 'Çiçek', tree: 'Ağaç' } as const;
export type Plant = keyof typeof PLANTS;
export interface Plot { plant: Plant; day: number; watered: number }
export const TOY_ITEMS = { kite: 'Uçurtma', robotToy: 'Oyuncak robot', puzzleCube: 'Renk küpü' } as const;
export type ToyId = keyof typeof TOY_ITEMS;

export interface AdventureSave {
  visited: string[];
  treasures: TreasureId[];
  records: ArcadeRecords;
  events: Partial<Record<EventId, number>>;
  keepsakes: ('tournament' | 'lookout')[];
  pet?: Pet;
  petCare: number;
  garden: (Plot | null)[];
  toys: ToyId[];
  week: number;
  weekPlaces: string[];
  weekSports: string[];
  weekCare: string[];
  weeklyClaimed: boolean;
}

export const PLACE_IDS: string[] = [...OUTDOOR_IDS, ...DISTRICTS.map(b => b.id)];
const WEEKLY_CARE = ['feed', 'pet', 'plant', 'recycle', 'clean'];
const unique = <T extends string>(values: readonly T[], input: unknown): T[] =>
  Array.isArray(input) ? values.filter(id => input.includes(id)) : [];
const record = (data: unknown): Record<string, unknown> =>
  data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {};
const int = (value: unknown, max: number, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : fallback;
export const weekOf = (day: number): number => Math.floor(day / 7);

export function readAdventure(value: unknown, day: number): AdventureSave {
  const s = record(value);
  const currentWeek = weekOf(day);
  const scores = record(s.records);
  const results: ArcadeRecords = {};
  for (const id of ARCADE_IDS) if (typeof scores[id] === 'number') results[id] = int(scores[id], ARCADE[id].total);
  const events = record(s.events);
  const completions: AdventureSave['events'] = {};
  for (const id of EVENT_IDS) if (typeof events[id] === 'number') completions[id] = int(events[id], eventCycle(day));
  const rawGarden = Array.isArray(s.garden) ? s.garden : [];
  const garden = Array.from({ length: 3 }, (_, i): Plot | null => {
    const plot = record(rawGarden[i]);
    return plot.plant === 'flower' || plot.plant === 'tree' ?
      { plant: plot.plant, day: int(plot.day, day), watered: int(plot.watered, day) } : null;
  });
  const activeWeek = s.week === currentWeek;
  return {
    visited: unique(PLACE_IDS, s.visited), treasures: unique(TREASURE_IDS, s.treasures), records: results, events: completions,
    keepsakes: unique(['tournament', 'lookout'], s.keepsakes),
    ...(s.pet === 'cat' || s.pet === 'dog' ? { pet: s.pet } : {}),
    petCare: int(s.petCare, 99999), garden,
    toys: unique(Object.keys(TOY_ITEMS) as ToyId[], s.toys), week: currentWeek,
    weekPlaces: activeWeek ? unique(PLACE_IDS, s.weekPlaces) : [],
    weekSports: activeWeek ? unique(ARCADE_IDS, s.weekSports) : [],
    weekCare: activeWeek ? unique(WEEKLY_CARE, s.weekCare) : [],
    weeklyClaimed: activeWeek && s.weeklyClaimed === true
  };
}

export function addUnique(list: string[], value: string): boolean {
  if (list.includes(value)) return false;
  list.push(value);
  return true;
}

export function weeklyReady(s: AdventureSave): boolean {
  return s.weekPlaces.length >= 4 && s.weekSports.length >= 2 && s.weekCare.length >= 2 && !s.weeklyClaimed;
}

export const GATE_STARS = 6;

export function gradeForStudy(points: number): number {
  return 5 + [25, 70, 125].filter(target => points >= target).length;
}

export const RECYCLE = [
  { item: 'Gazete', bin: 'Kâğıt' },
  { item: 'Cam kavanoz', bin: 'Cam' },
  { item: 'Plastik şişe', bin: 'Plastik' },
  { item: 'Karton kutu', bin: 'Kâğıt' },
  { item: 'Cam şişe', bin: 'Cam' }
] as const;

export const ROBOT_COURSE = { width: 5, start: 20, goal: 4, walls: [5, 6, 8, 13, 16, 17] } as const;
export const ROBOT_DIRECTIONS = ['up', 'right', 'down', 'left'] as const;
export type RobotDirection = typeof ROBOT_DIRECTIONS[number];
export const ROBOT_LABELS: Record<RobotDirection, string> = { up: '↑ Yukarı', right: '→ Sağ', down: '↓ Aşağı', left: '← Sol' };

export function runRobot(program: readonly RobotDirection[]): { path: number[]; reached: boolean } {
  const course = ROBOT_COURSE;
  const path: number[] = [course.start];
  for (const direction of program) {
    const index = path[path.length - 1];
    const x = index % course.width + (direction === 'right' ? 1 : direction === 'left' ? -1 : 0);
    const y = Math.floor(index / course.width) + (direction === 'up' ? -1 : direction === 'down' ? 1 : 0);
    const next = y * course.width + x;
    if (x < 0 || x >= course.width || y < 0 || y >= course.width || course.walls.some(wall => wall === next)) break;
    path.push(next);
    if (next === course.goal) break;
  }
  return { path, reached: path[path.length - 1] === course.goal };
}
