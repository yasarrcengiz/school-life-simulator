import { readAdventure } from '../core/adventure';
import type { AdventureSave } from '../core/adventure';
import { BADGE_IDS, EXPLORATION_PLACES, REWARDS } from '../core/progress';
import type { BadgeId } from '../core/progress';
import { FRIEND_LEVEL_MAX, STUDENTS } from '../core/school';
import type { FriendLevels } from '../core/school';
import type { Giver, Quest } from '../core/quests';
import { DEFAULT_APPEARANCE } from '../entities/character';
import type { Appearance } from '../entities/character';
import { ROOMS, SPAWN_TOWN, TOWN_BOUND } from '../world/layout';
import type { LocationId } from '../world/layout';

export interface Settings {
  volume: number;
  quality: 'low' | 'normal' | 'high';
  minimap: boolean;
}

export interface SaveData {
  version: 1;
  appearance: Appearance;
  day: number;
  minute: number;
  loc: LocationId;
  x: number; y: number; z: number;
  yaw: number; pitch: number; facing: number;
  firstPerson: boolean;
  money: number; energy: number; hunger: number; happiness: number; study: number;
  shots: number; made: number;
  stars: number;
  badges: BadgeId[];
  visited: string[];
  flags: string[];
  friendships?: FriendLevels;
  adventure?: AdventureSave;
  cart: string[];
  bike: { x: number; z: number; rotation: number; riding: boolean };
  quests: Record<Giver, Pick<Quest, 'state' | 'progress' | 'purchased'>>;
}

type Data = Record<string, unknown>;
const object = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const number = (value: unknown, fallback: number, min = 0, max = 1e7): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
const choice = <T extends string>(value: unknown, values: readonly T[], fallback: T): T =>
  values.find(item => item === value) ?? fallback;
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const SAVE_KEY = 'sls.game.v1';
const SETTINGS_KEY = 'sls.settings.v1';

function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}

function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function normalizeAppearance(value: unknown, stars: number): Appearance {
  const a = object(value);
  const defaults = DEFAULT_APPEARANCE;
  const style = choice(a.style, ['tshirt', 'hoodie', 'uniform', 'dress', 'varsity'], defaults.style);
  const accessories = ['none', 'cap', 'glasses', 'headphones', 'bow', 'medal'];
  return {
    name: typeof a.name === 'string' ? a.name.trim().slice(0, 14) || defaults.name : defaults.name,
    gender: choice(a.gender, ['boy', 'girl', 'other'], defaults.gender),
    style: style === 'varsity' && stars < REWARDS.varsity ? defaults.style : style,
    accessory: a.accessory === 'medal' && stars < REWARDS.medal ? defaults.accessory : choice(a.accessory, accessories, defaults.accessory),
    model: choice(a.model, ['classic', 'round', 'sport'], defaults.model),
    shoes: choice(a.shoes, ['school', 'sneakers', 'boots'], defaults.shoes),
    backpack: choice(a.backpack, ['red', 'blue', 'none'], defaults.backpack),
    hairStyle: choice(a.hairStyle, ['short', 'long', 'ponytail'], defaults.hairStyle),
    shirt: Math.floor(number(a.shirt, defaults.shirt, 0, 0xffffff)),
    pants: Math.floor(number(a.pants, defaults.pants, 0, 0xffffff)),
    skin: Math.floor(number(a.skin, defaults.skin, 0, 0xffffff)),
    hair: Math.floor(number(a.hair, defaults.hair, 0, 0xffffff))
  };
}

export function loadSave(): SaveData | null {
  const s = object(read(SAVE_KEY));
  if (s.version !== 1 || typeof s.x !== 'number' || typeof s.z !== 'number' || typeof s.day !== 'number') return null;
  const day = Math.floor(number(s.day, 0));
  const stars = Math.floor(number(s.stars, 0));
  const scanQuest = (giver: Giver): SaveData['quests'][Giver] => {
    const q = object(object(s.quests)[giver]);
    return { state: choice(q.state, ['offered', 'active', 'done', 'claimed'], 'offered'), progress: Math.floor(number(q.progress, 0)),
      ...(Array.isArray(q.purchased) ? { purchased: strings(q.purchased) } : {}) };
  };
  const bike = object(s.bike);
  const storedFriends = object(s.friendships);
  const friendships: FriendLevels = {};
  for (const id of STUDENTS) {
    const value = Math.floor(number(storedFriends[id], 0, 0, FRIEND_LEVEL_MAX));
    if (value) friendships[id] = value;
  }
  const locs: LocationId[] = ['town', ...Object.keys(ROOMS) as (keyof typeof ROOMS)[]];
  const shots = Math.floor(number(s.shots, 0));
  return {
    version: 1, appearance: normalizeAppearance(s.appearance, stars), day, stars,
    minute: number(s.minute, 420, 0, 1439.999),
    loc: choice(s.loc, locs, 'town'),
    x: number(s.x, SPAWN_TOWN.x, -1000, 1000), y: number(s.y, 0, 0, 15), z: number(s.z, SPAWN_TOWN.z, -1000, 1000),
    yaw: number(s.yaw, SPAWN_TOWN.yaw, -Math.PI, Math.PI), pitch: number(s.pitch, -0.28, -1.15, 0.5),
    facing: number(s.facing, 0, -Math.PI, Math.PI), firstPerson: s.firstPerson === true,
    money: number(s.money, 150), energy: number(s.energy, 100, 0, 100), hunger: number(s.hunger, 85, 0, 100),
    happiness: number(s.happiness, 70, 0, 100), study: number(s.study, 0), shots, made: Math.floor(number(s.made, 0, 0, shots)),
    badges: BADGE_IDS.filter(id => strings(s.badges).includes(id)),
    visited: EXPLORATION_PLACES.filter(id => strings(s.visited).includes(id)),
    flags: strings(s.flags).filter(flag => flag.startsWith(day + ':')),
    ...(s.friendships === undefined ? {} : { friendships }),
    ...(s.adventure === undefined ? {} : { adventure: readAdventure(s.adventure, day) }),
    cart: strings(s.cart),
    bike: { x: number(bike.x, -12, -TOWN_BOUND, TOWN_BOUND), z: number(bike.z, 11, -TOWN_BOUND, TOWN_BOUND),
      rotation: number(bike.rotation, Math.PI / 2, -Math.PI, Math.PI), riding: bike.riding === true },
    quests: { Anne: scanQuest('Anne'), Baba: scanQuest('Baba') }
  };
}

export const storeSave = (save: SaveData): boolean => write(SAVE_KEY, save);

export function openSaveSession() {
  let expected: string | null;
  try { expected = localStorage.getItem(SAVE_KEY); } catch { expected = null; }
  return {
    current(): boolean {
      try { return localStorage.getItem(SAVE_KEY) === expected; } catch { return true; }
    },
    store(data: SaveData): boolean {
      try {
        if (localStorage.getItem(SAVE_KEY) !== expected) return false;
        const snapshot = JSON.stringify(data);
        localStorage.setItem(SAVE_KEY, snapshot);
        expected = snapshot;
        return true;
      } catch { return false; }
    }
  };
}

export function loadSettings(): Settings {
  const s = object(read(SETTINGS_KEY));
  return {
    volume: number(s.volume, 50, 0, 100),
    quality: choice(s.quality, ['low', 'normal', 'high'], 'normal'),
    minimap: s.minimap !== false
  };
}

export const storeSettings = (settings: Settings): boolean => write(SETTINGS_KEY, settings);
