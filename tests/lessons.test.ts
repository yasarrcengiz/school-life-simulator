import { describe, expect, it } from 'vitest';
import { ACTIVITIES, BOARD_ACTIVITIES, MEMORY_ICONS, MemoryGame, activityReward, passedActivity, questionsFor } from '../src/core/lessons';
import type { ActivityId } from '../src/core/lessons';

describe('Dersler ve mini oyunlar', () => {
  it('tahta etkinliklerinin beklenen sayıda çözülebilir sorusu var', () => {
    const ids = BOARD_ACTIVITIES.filter(id => id !== 'memory');
    for (const day of Array.from({ length: 40 }, (_, i) => i)) {
      for (const id of [...ids, 'library'] as Exclude<ActivityId, 'memory'>[]) {
        const questions = questionsFor(id, day);
        expect(questions).toHaveLength(id === 'exam' ? 4 : id === 'challenge' ? 5 : 3);
        for (const q of questions) {
          expect(q.options).toHaveLength(3);
          expect(new Set(q.options).size).toBe(3);
          expect(q.options[q.correct]).toBeTruthy();
          expect(q.feedback).toBeTruthy();
        }
      }
    }
  });

  it('kitapları okuma parçalarıyla ve deneyleri ayrı gözlemlerle sunar', () => {
    const readings = questionsFor('library', 0);
    const science = questionsFor('science', 0);
    expect(readings.every(q => q.reading?.includes('\n'))).toBe(true);
    expect(science.map(q => q.experiment).sort()).toEqual(['float', 'ice', 'shadow']);
  });

  it('sınıf yarışması eşiğini ve günlük tekrar ödülünü uygular', () => {
    expect(passedActivity('challenge', 3, 5)).toBe(false);
    expect(passedActivity('challenge', 4, 5)).toBe(true);
    expect(passedActivity('math', 1, 3)).toBe(false);
    expect(passedActivity('math', 2, 3)).toBe(true);
    expect(passedActivity('exam', 3, 4)).toBe(true);
    expect(passedActivity('memory', 5, 6)).toBe(false);
    for (const id of Object.keys(ACTIVITIES) as ActivityId[]) {
      expect(activityReward(id, false)?.study).toBeGreaterThan(0);
      expect(activityReward(id, true)).toBeNull();
    }
  });

  it('hafıza oyununda eşsiz veya tekrarlanan kartlar ilerleme oluşturmaz', () => {
    const game = new MemoryGame(1);
    const different = game.cards.findIndex(icon => icon !== game.cards[0]);
    game.flip(0);
    game.flip(0);
    expect(game.turns).toBe(0);
    game.flip(different);
    expect(game.turns).toBe(1);
    expect(game.pairs).toBe(0);
    game.flip(game.cards.length - 1);
    expect(game.open).toEqual([0, different]);
    game.clear();
    for (let icon = 0; icon < MEMORY_ICONS.length; icon++) {
      const pair = game.cards.flatMap((card, index) => card === icon ? [index] : []);
      expect(pair).toHaveLength(2);
      pair.forEach(index => game.flip(index));
      game.flip(pair[0]);
      expect(game.open).toEqual([]);
    }
    expect(game.pairs).toBe(MEMORY_ICONS.length);
    expect(game.turns).toBe(MEMORY_ICONS.length + 1);
  });
});
