/**
 * Günlük aile görevleri (saf, deterministik). Her gün Anne ve Baba'dan birer görev
 * gelir; gün ilerledikçe hedef ve zorluk artar, ödül de artar.
 */
import { PRODUCTS } from '../world/layout';

export type Giver = 'Anne' | 'Baba';
export type QuestKind = 'buy' | 'study' | 'bench' | 'basket' | 'race' | 'sport';
export type QuestState = 'offered' | 'active' | 'done' | 'claimed';

export interface Quest {
  giver: Giver; kind: QuestKind; day: number;
  title: string; desc: string;
  target: number; progress: number;
  items?: string[];       // buy: gereken ürünler
  purchased?: string[];
  rank?: number;          // race: bu sıra veya daha iyisi
  reward: number; level: number;
  state: QuestState;
}

export type QuestEvent =
  | { t: 'checkout'; items: string[] }
  | { t: 'study' } | { t: 'basket' } | { t: 'sport' }
  | { t: 'bench'; seconds: number }
  | { t: 'race'; place: number };

const POOL: Record<Giver, QuestKind[]> = {
  Anne: ['buy', 'study', 'bench'],
  Baba: ['basket', 'race', 'sport']
};
const BASE_REWARD: Record<QuestKind, number> = { buy: 30, study: 25, bench: 20, basket: 28, race: 70, sport: 30 };

/** Zorluk seviyesi: her 2 günde bir artar. */
export const levelOf = (day: number) => Math.floor(day / 2);

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function generateQuest(giver: Giver, day: number): Quest {
  const pool = POOL[giver];
  const kind = pool[(day + (giver === 'Baba' ? 1 : 0)) % pool.length];
  const level = levelOf(day);
  const n = Math.min(1 + level, 6);
  let title = '', desc = '', items: string[] | undefined, rank: number | undefined, target = n;
  switch (kind) {
    case 'buy': {
      const r = rng(day * 977 + 13);
      const names = PRODUCTS.map(p => p.name);
      const count = Math.min(1 + level, 4);
      items = [];
      while (items.length < count) { const nm = names[Math.floor(r() * names.length)]; if (!items.includes(nm)) items.push(nm); }
      target = items.length; title = 'Market alışverişi';
      desc = `Marketten ${items.join(', ')} al ve kasada öde.`; break;
    }
    case 'study': title = 'Ders çalış'; desc = `Evdeki ders masasında ${n} kez ders çalış.`; break;
    case 'bench': title = 'Biraz dinlen'; desc = `Şehirdeki banklarda ${n} kez en az 6 saniye dinlen.`; break;
    case 'basket': title = 'Basketbol antrenmanı'; desc = `Spor salonunda ${n + 1} basket at.`; target = n + 1; break;
    case 'race': {
      rank = Math.max(1, 3 - Math.floor(level / 1.5)); target = 1; title = 'Bisiklet yarışı';
      desc = rank === 1 ? 'Bisiklet yarışını birinci bitir.' : `Bisiklet yarışını ilk ${rank} içinde bitir.`; break;
    }
    case 'sport': title = 'Spor yap'; desc = `Spor salonundaki ekipmanlarla ${n} kez antrenman yap.`; break;
  }
  const reward = BASE_REWARD[kind] + level * 20 + (target - 1) * 8 + (kind === 'race' ? (3 - (rank ?? 3)) * 20 : 0);
  return { giver, kind, day, title, desc, target, progress: 0, items, rank, reward, level, state: 'offered' };
}

export class QuestBoard {
  day = -1;
  quests: Record<Giver, Quest> = { Anne: generateQuest('Anne', 0), Baba: generateQuest('Baba', 0) };

  /** Yeni gün: eski görevler (alınmamış ödüller dahil) sona erer, yeni görevler gelir. */
  sync(day: number): boolean {
    if (day === this.day) return false;
    this.day = day;
    this.quests = { Anne: generateQuest('Anne', day), Baba: generateQuest('Baba', day) };
    return true;
  }

  accept(g: Giver): void { const q = this.quests[g]; if (q.state === 'offered') q.state = 'active'; }

  /** Ödülü verir (para miktarı döner, yoksa 0). */
  claim(g: Giver): number { const q = this.quests[g]; if (q.state !== 'done') return 0; q.state = 'claimed'; return q.reward; }

  /** Oyun olayı: etkin görevlerin ilerlemesini günceller; tamamlanan görevlerin listesini döndürür. */
  onEvent(ev: QuestEvent): Quest[] {
    const completed: Quest[] = [];
    for (const g of ['Anne', 'Baba'] as Giver[]) {
      const q = this.quests[g];
      if (q.state !== 'active') continue;
      switch (ev.t) {
        case 'checkout':
          if (q.kind === 'buy' && q.items) {
            q.purchased = q.items.filter(item => q.purchased?.includes(item) || ev.items.includes(item));
            q.progress = q.purchased.length;
          }
          break;
        case 'study': if (q.kind === 'study') q.progress++; break;
        case 'basket': if (q.kind === 'basket') q.progress++; break;
        case 'sport': if (q.kind === 'sport') q.progress++; break;
        case 'bench': if (q.kind === 'bench' && ev.seconds >= 6) q.progress++; break;
        case 'race': if (q.kind === 'race' && q.rank !== undefined && ev.place <= q.rank) q.progress = 1; break;
      }
      if (q.progress >= q.target) { q.progress = q.target; q.state = 'done'; completed.push(q); }
    }
    return completed;
  }
}
