import { describe, expect, it } from 'vitest';
import { ARCADE, ARCADE_IDS, HideGame, RunningGame, ShotGame, TagGame, TennisGame, knockPins, meter, tournamentWins } from '../src/core/arcade';
import { EVENT_IDS, ROBOT_COURSE, addUnique, climate, eventAvailable, gradeForStudy, readAdventure, runRobot, weeklyReady } from '../src/core/adventure';
import { buildTownCollision } from '../src/world/colliders';
import { BUS_STOPS, CLEANUP_SPOTS, GARDEN_PLOTS, TOWN_STATIONS, TREASURES } from '../src/world/district';

describe('Şehir, takvim ve kayıt', () => {
  it('açık istasyonların, durakların ve toplama noktalarının etkileşim mesafesi boş', () => {
    const town = buildTownCollision();
    for (const item of [...TOWN_STATIONS, ...BUS_STOPS, ...GARDEN_PLOTS, ...CLEANUP_SPOTS, ...Object.values(TREASURES)]) {
      expect(town.collidesAt(item.x, item.z, 0, 0.45), JSON.stringify(item)).toBe(false);
    }
  });

  it('yağış ve mevsimler oyun zamanına göre değişir', () => {
    expect(climate(0, 420)).toEqual({ season: 'spring', weather: 'clear' });
    expect(climate(0, 540).weather).toBe('rain');
    expect(climate(7, 420).season).toBe('summer');
    expect(climate(14, 420).season).toBe('autumn');
    expect(climate(21, 180)).toEqual({ season: 'winter', weather: 'snow' });
    expect(climate(28, 420).season).toBe('spring');
  });

  it('geçersiz kayıt değerlerini temizler, haftayı yeniler ve koleksiyonu korur', () => {
    const state = readAdventure({
      visited: ['park', 'park', 'yok'], treasures: ['leaf', 'ticket', 'ticket'],
      records: { bowling: 200, hoops: -3 }, events: { fairDay: 0 },
      toys: ['kite', 'invalid'], keepsakes: ['tournament', 'unknown'], garden: [{ plant: 'tree', day: 2, watered: 4 }], pet: 'cat',
      week: 0, weekPlaces: ['zoo', 'park', 'fair', 'bowlingHall'], weekSports: ['tag', 'run'], weekCare: ['clean', 'plant']
    }, 5);
    expect(state.records).toEqual({ bowling: 30, hoops: 0 });
    expect(state.toys).toEqual(['kite']);
    expect(state.visited).toEqual(['park']);
    expect(weeklyReady(state)).toBe(true);
    expect(addUnique(state.weekPlaces, 'park')).toBe(false);
    const newWeek = readAdventure(state, 7);
    expect(weeklyReady(newWeek)).toBe(false);
    expect(newWeek.weekPlaces).toEqual([]);
    expect(newWeek.garden[0]?.plant).toBe('tree');
    expect(newWeek.pet).toBe('cat');
    expect(newWeek.keepsakes).toEqual(['tournament']);
    expect(newWeek.treasures).toEqual(['leaf', 'ticket']);
  });

  it('takvim on dört oyun gününde döner ve sınıf puan eşiklerini korur', () => {
    expect(EVENT_IDS).toHaveLength(12);
    expect(eventAvailable('april', 7)).toBe(true);
    expect(eventAvailable('april', 21)).toBe(true);
    expect(eventAvailable('april', 8)).toBe(false);
    expect([0, 25, 70, 125].map(gradeForStudy)).toEqual([5, 6, 7, 8]);
  });

  it('robot sınırda veya engelde durur, geçerli rotada bayrağa ulaşır', () => {
    expect(runRobot(['left'])).toEqual({ path: [ROBOT_COURSE.start], reached: false });
    expect(runRobot(['right', 'up'])).toEqual({ path: [20, 21], reached: false });
    expect(runRobot(['up', 'up', 'right', 'right', 'up', 'up', 'right', 'right']).reached).toBe(true);
  });
});

describe('Yeni sporlar ve mini oyunlar', () => {
  it('iyi atışları sayar ve tamamlanan tur tekrar puan üretmez', () => {
    expect(meter(0)).toBe(0);
    expect(meter(1 / 1.13)).toBeCloseTo(1);
    for (const id of ['football', 'hoops', 'bowling'] as const) {
      const game = new ShotGame(id, 8);
      while (!game.finished) game.shoot(0.68);
      const points = game.points;
      game.shoot(0.68);
      expect(game.points).toBe(points);
      expect(points).toBe(ARCADE[id].total);
    }
    expect(knockPins([0, 1, 2], 0, 1)).toEqual([]);
  });

  it('koşuda sırayla adım gerekir ve parkurda zıplamak ceza almayı önler', () => {
    const race = new RunningGame('run');
    race.step('left'); race.step('left');
    expect(race.energy).toBe(1.75);
    for (let i = 0; !race.finished && i < 800; i++) {
      if (i % 4 === 0) race.step(i % 8 === 0 ? 'right' : 'left');
      race.update(0.05);
    }
    expect(race.result).toBe(1);
    const parkour = new RunningGame('jump');
    for (let i = 0; !parkour.finished && i < 800; i++) {
      if (i % 4 === 0) parkour.step(i % 8 === 0 ? 'left' : 'right');
      if (parkour.markers.some(mark => mark - parkour.distance > 0 && mark - parkour.distance < 3)) parkour.leap();
      parkour.update(0.05);
    }
    expect(parkour.crossed).toBe(4);
    expect(parkour.missed).toBe(0);
  });

  it('saklambaç bitişi, yakalamaca sınırı ve masa tenisi sayısı tutarlıdır', () => {
    const hide = new HideGame(5);
    hide.guess((hide.hidden + 1) % 9);
    expect(hide.clue).toMatch(/solda|ortada|sağda/);
    while (!hide.finished) hide.guess(hide.hidden);
    expect(hide.points).toBe(4);
    const tag = new TagGame(7);
    tag.move('left');
    expect(tag.turns).toBe(0);
    tag.rival = [1, 4];
    tag.move('right');
    expect(tag.caught).toBe(true);
    const tennis = new TennisGame();
    tennis.x = 0.1; tennis.y = 0.03; tennis.vx = 0; tennis.vy = -0.6;
    tennis.update(0.1);
    expect(tennis.score).toBe(1);
  });

  it('turnuvada yalnızca farklı branşların başarılarını sayar', () => {
    expect(ARCADE_IDS.length).toBe(10);
    expect(tournamentWins({ football: 2, run: 1, bowling: 18, tag: 1 })).toBe(2);
  });
});
