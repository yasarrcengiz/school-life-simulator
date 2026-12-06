import { afterEach, describe, expect, it, vi } from 'vitest';
import { Progress } from '../src/core/progress';
import { DEFAULT_APPEARANCE } from '../src/entities/character';
import { loadSave, loadSettings, normalizeAppearance, openSaveSession, storeSave, storeSettings } from '../src/game/persistence';
import type { SaveData } from '../src/game/persistence';

const save: SaveData = {
  version: 1, appearance: { ...DEFAULT_APPEARANCE, name: 'Deniz', style: 'varsity', accessory: 'medal' },
  day: 3, minute: 615, loc: 'club', x: 230, y: 0, z: 3, yaw: 0, pitch: -0.28, facing: 0, firstPerson: true,
  money: 208, energy: 94, hunger: 60, happiness: 80, study: 9, shots: 6, made: 3,
  stars: 3, badges: ['quest', 'quiz'], visited: ['school'], flags: ['3:quiz'], cart: ['Meyve suyu'],
  bike: { x: -12, z: 11, rotation: 0, riding: false },
  quests: { Anne: { state: 'claimed', progress: 3 }, Baba: { state: 'active', progress: 1 } }
};

function memoryStorage(): Map<string, string> {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); }
  });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe('İlerleme ve kayıt', () => {
  it('başarı rozetinin yıldızlarını yalnızca ilk kazanışta ekler', () => {
    const progress = new Progress();
    expect(progress.earn('race')).toBe(true);
    expect(progress.earn('race')).toBe(false);
    expect(progress.stars).toBe(2);
    expect([...progress.badges]).toEqual(['race']);
  });

  it('yıldız toplamına göre ödül görünümünü korur', () => {
    expect(normalizeAppearance(save.appearance, 0)).toMatchObject({ style: 'tshirt', accessory: 'none' });
    expect(normalizeAppearance(save.appearance, 2)).toMatchObject({ style: 'varsity', accessory: 'none' });
    expect(normalizeAppearance(save.appearance, 3)).toMatchObject({ style: 'varsity', accessory: 'medal' });
    expect(normalizeAppearance({ style: 'dress', accessory: 'bow' }, 0))
      .toMatchObject({ style: 'dress', accessory: 'bow' });
  });

  it('eski sekme kapanırken güncel kaydı ezmez', () => {
    memoryStorage();
    const active = openSaveSession();
    const stale = openSaveSession();
    expect(active.store(save)).toBe(true);
    expect(stale.current()).toBe(false);
    expect(stale.store({ ...save, money: 0 })).toBe(false);
    expect(loadSave()?.money).toBe(save.money);
    expect(active.store({ ...save, money: 300 })).toBe(true);
  });

  it('oyunu ve ayarları bağımsız saklar', () => {
    memoryStorage();
    expect(loadSave()).toBeNull();
    expect(storeSave(save)).toBe(true);
    expect(storeSettings({ volume: 0, quality: 'low', minimap: false })).toBe(true);
    expect(loadSave()).toEqual(save);
    expect(loadSettings()).toEqual({ volume: 0, quality: 'low', minimap: false });
  });

  it('bozuk ve farklı sürümdeki kayıtları açmadan güvenle geçer', () => {
    const data = memoryStorage();
    data.set('sls.game.v1', '{');
    expect(loadSave()).toBeNull();
    data.set('sls.game.v1', JSON.stringify({ ...save, version: 99 }));
    expect(loadSave()).toBeNull();
  });

  it('tarayıcı depolama erişimini engellediğinde oyunu durdurmaz', () => {
    const fail = () => { throw new Error('Storage blocked'); };
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail });
    expect(loadSave()).toBeNull();
    expect(storeSave(save)).toBe(false);
    expect(loadSettings()).toEqual({ volume: 50, quality: 'normal', minimap: true });
  });
});
