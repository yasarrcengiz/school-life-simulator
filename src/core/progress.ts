export const BADGES = {
  quest: { title: 'İlk Görev', hint: 'Bir günlük görevi tamamla.', stars: 1 },
  quiz: { title: 'Meraklı Öğrenci', hint: 'Öğretmenin sorusunu doğru cevapla.', stars: 1 },
  basket: { title: 'İlk Basket', hint: 'Spor salonunda bir basket at.', stars: 1 },
  race: { title: 'Pist Madalyası', hint: 'Bisiklet yarışını tamamla.', stars: 2 },
  explorer: { title: 'Şehir Kaşifi', hint: 'Ev, okul, market ve spor salonunu ziyaret et.', stars: 1 }
} as const;

export type BadgeId = keyof typeof BADGES;
export const BADGE_IDS = Object.keys(BADGES) as BadgeId[];
export const REWARDS = { varsity: 2, medal: 3, club: 3 } as const;
export const EXPLORATION_PLACES = ['home', 'school', 'market', 'sports'] as const;

export class Progress {
  stars = 0;
  readonly badges = new Set<BadgeId>();
  readonly visited = new Set<string>();

  earn(id: BadgeId): boolean {
    if (this.badges.has(id)) return false;
    this.badges.add(id);
    this.stars += BADGES[id].stars;
    return true;
  }
}
