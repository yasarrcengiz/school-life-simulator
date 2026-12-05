import type { LocationId } from '../world/layout';
import { seededRandom } from '../world/layout';

const SCHOOL_DAY = [
  { start: 0, label: 'Okula hazırlık', routine: 'homeroom' },
  { start: 480, label: 'Sabah dersi', routine: 'homeroom' },
  { start: 580, label: 'Sabah teneffüsü', routine: 'recess' },
  { start: 600, label: 'Fen ve dil dersleri', routine: 'classes' },
  { start: 705, label: 'Öğle arası', routine: 'lunch' },
  { start: 750, label: 'Öğleden sonra dersleri', routine: 'classes' },
  { start: 870, label: 'Son teneffüs', routine: 'recess' },
  { start: 890, label: 'Son ders', routine: 'homeroom' },
  { start: 930, label: 'Okul çıkışı', routine: 'after' }
] as const;

export const SCHOOL_SCHEDULE = SCHOOL_DAY.slice(1);
export type Routine = typeof SCHOOL_DAY[number]['routine'];
export type RecessMode = 'team' | 'race';
export const isBreak = (routine: Routine): boolean => routine === 'recess' || routine === 'lunch';

export function schoolPeriod(minute: number) {
  for (let i = SCHOOL_DAY.length - 1; i > 0; i--) {
    if (minute >= SCHOOL_DAY[i].start) return { ...SCHOOL_DAY[i], next: SCHOOL_DAY[i + 1]?.start };
  }
  return { ...SCHOOL_DAY[0], next: SCHOOL_DAY[1].start };
}

export function schoolTime(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export const FRIENDS = {
  zeynep: { name: 'Zeynep', trait: 'Meraklı ve planlı', task: 'Matematik dersindeki soruları çöz, sonra nasıl yaptığını Zeynep’e anlat.', goal: 'lesson:math' },
  mert: { name: 'Mert', trait: 'Enerjik ve yarışmayı sever', task: 'Teneffüste bayrak oyununu tamamla, sonra sonucu Mert’e anlat.', goal: 'recess-game' },
  elif: { name: 'Elif', trait: 'Sakin ve kitap kurdu', task: 'Okuma masasındaki öyküleri bitir, sonra Elif’le konuş.', goal: 'lesson:library' },
  baran: { name: 'Baran', trait: 'Neşeli ve bilmecelere düşkün', task: 'Akıllı tahtada örüntü bulmacasını bitir, sonra Baran’a uğra.', goal: 'lesson:puzzle' }
} as const;

export type StudentId = keyof typeof FRIENDS;
export const STUDENTS = Object.keys(FRIENDS) as StudentId[];
export type FriendLevels = Partial<Record<StudentId, number>>;
export const FRIEND_LEVEL_MAX = 8;
export const FRIENDSHIP_THRESHOLD = 3;

export function friendLabel(points: number): string {
  if (points >= 6) return 'Yakın arkadaş';
  if (points >= FRIENDSHIP_THRESHOLD) return 'Arkadaş';
  if (points > 0) return 'Tanıştınız';
  return 'Henüz tanışmadınız';
}

export interface StudentSpot {
  loc: LocationId;
  x: number;
  z: number;
  path?: [number, number][];
}

const CLASS_SPOTS: Record<StudentId, StudentSpot> = {
  zeynep: { loc: 'scienceRoom', x: -2.6, z: 1.8 },
  mert: { loc: 'scienceRoom', x: 2.4, z: 1.8 },
  elif: { loc: 'languageRoom', x: -2.6, z: 1.8 },
  baran: { loc: 'languageRoom', x: 2.4, z: 1.8 }
};
const RECESS_SPOTS: Record<StudentId, StudentSpot> = {
  zeynep: { loc: 'recess', x: -3, z: -1.8, path: [[-3, -1.8], [-3, 1.6]] },
  mert: { loc: 'recess', x: 3, z: -1.8, path: [[3, -1.8], [3, 1.6]] },
  elif: { loc: 'library', x: -2.8, z: 2.4 },
  baran: { loc: 'recess', x: 2.6, z: 3.1 }
};
const LUNCH_SPOTS: Record<StudentId, StudentSpot> = {
  zeynep: { loc: 'canteen', x: -2.8, z: 1.8 },
  mert: { loc: 'recess', x: 3, z: -1.8, path: [[3, -1.8], [3, 1.6]] },
  elif: { loc: 'canteen', x: 2.8, z: 1.8 },
  baran: { loc: 'recess', x: 2.6, z: 3.1 }
};
const AFTER_SPOTS: Record<StudentId, StudentSpot> = {
  zeynep: { loc: 'school', x: 0, z: 4.2, path: [[0, 4.2], [0, 0]] },
  mert: { loc: 'sports', x: -3, z: 4 },
  elif: { loc: 'library', x: -2.8, z: 2.4 },
  baran: { loc: 'school', x: 3.7, z: 6.7 }
};

export function studentSpot(id: StudentId, routine: Routine): StudentSpot | undefined {
  switch (routine) {
    case 'classes': return CLASS_SPOTS[id];
    case 'recess': return RECESS_SPOTS[id];
    case 'lunch': return LUNCH_SPOTS[id];
    case 'after': return AFTER_SPOTS[id];
    default: return undefined;
  }
}

export const CANTEEN_MENU = [
  { name: 'Peynirli tost', price: 18, fullness: 28 },
  { name: 'Ayran', price: 8, fullness: 12 },
  { name: 'Elma', price: 6, fullness: 14 }
] as const;

export function buySnack(money: number, hunger: number, item: typeof CANTEEN_MENU[number]) {
  if (money < item.price) return { ok: false, message: 'Bu yiyecek için paran yetmiyor.' } as const;
  if (hunger >= 100) return { ok: false, message: 'Tokluk göstergen zaten dolu.' } as const;
  return { ok: true, money: money - item.price, hunger: Math.min(100, hunger + item.fullness) } as const;
}

export const BATONS = ['🔴 Kırmızı', '🔵 Mavi', '🟡 Sarı', '🟢 Yeşil'] as const;

export class RecessGame {
  readonly course: number[];
  readonly rival: number;
  leg = 0;
  score = 0;
  partnerPasses = 0;

  constructor(readonly mode: RecessMode, day: number, student: StudentId) {
    const rng = seededRandom(day * 419 + STUDENTS.indexOf(student) * 73 + 17);
    this.course = Array.from({ length: mode === 'team' ? 7 : 5 }, (_, i) => {
      const start = i % BATONS.length;
      return (start + Math.floor(rng() * BATONS.length)) % BATONS.length;
    });
    this.rival = 2 + Math.floor(rng() * 3);
  }

  get completed(): boolean { return this.leg >= this.course.length; }

  pass(color: number): { correct: boolean; helped: boolean } | null {
    if (this.completed || !Number.isInteger(color) || color < 0 || color >= BATONS.length) return null;
    const correct = this.course[this.leg++] === color;
    if (correct) this.score++;
    const helped = this.mode === 'team' && !this.completed;
    if (helped) {
      this.leg++;
      this.partnerPasses++;
    }
    return { correct, helped };
  }
}
