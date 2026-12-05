import { afterEach, describe, expect, it, vi } from 'vitest';
import { BATONS, CANTEEN_MENU, RecessGame, STUDENTS, buySnack, friendLabel, isBreak, schoolPeriod, studentSpot } from '../src/core/school';
import { NPC_RADIUS } from '../src/entities/npc';
import { loadSave, storeSave } from '../src/game/persistence';
import { buildRoomCollision } from '../src/world/colliders';
import { CAMPUS_DOORS, ROOMS } from '../src/world/layout';
import type { CampusRoomId, InteriorId } from '../src/world/layout';

afterEach(() => vi.unstubAllGlobals());

describe('Okul ve arkadaşlık', () => {
  it('zil çaldığında bir sonraki rutin başlar', () => {
    expect(schoolPeriod(579.99)).toMatchObject({ routine: 'homeroom', next: 580 });
    expect(schoolPeriod(580)).toMatchObject({ routine: 'recess', next: 600 });
    expect(schoolPeriod(600)).toMatchObject({ routine: 'classes', next: 705 });
    expect(isBreak(schoolPeriod(705).routine)).toBe(true);
    expect(schoolPeriod(930).next).toBeUndefined();
    expect(studentSpot('elif', 'recess')?.loc).toBe('library');
    expect(studentSpot('elif', 'classes')?.loc).toBe('languageRoom');
  });

  it('öğrencilerin tüm etkinlik noktaları ve yürüyüş güzergâhları boşta kalır', () => {
    for (const routine of ['classes', 'recess', 'lunch', 'after'] as const) {
      for (const id of STUDENTS) {
        const spot = studentSpot(id, routine)!;
        const room = ROOMS[spot.loc as InteriorId];
        const collision = buildRoomCollision(room);
        const locations = spot.path ?? [[spot.x, spot.z]];
        for (let i = 0; i < locations.length; i++) {
          const [x, z] = locations[i];
          const [fromX, fromZ] = locations[Math.max(0, i - 1)];
          for (let step = 0; step <= 10; step++) {
            const fraction = step / 10;
            expect(collision.collidesAt(room.cx + fromX + (x - fromX) * fraction,
              room.cz + fromZ + (z - fromZ) * fraction, 0, NPC_RADIUS), `${routine}: ${id}`).toBe(false);
          }
        }
      }
    }
  });

  it('kampüs odalarının her biri güvenli bir girişe ve sınıfa dönüşe sahiptir', () => {
    const school = ROOMS.school;
    const collision = buildRoomCollision(school);
    for (const id of Object.keys(CAMPUS_DOORS) as CampusRoomId[]) {
      const door = CAMPUS_DOORS[id];
      expect(school.interactions.some(action => action.destination === id)).toBe(true);
      expect(ROOMS[id].interactions.some(action => action.action === 'exit')).toBe(true);
      expect(collision.collidesAt(school.cx + door.x - Math.sign(door.x) * 1.4, school.cz + door.z, 0, 0.45)).toBe(false);
    }
  });

  it('kantin ücret ve tokluk sınırlarını uygular', () => {
    const toast = CANTEEN_MENU[0];
    expect(buySnack(17, 75, toast).ok).toBe(false);
    expect(buySnack(20, 100, toast).ok).toBe(false);
    expect(buySnack(20, 80, toast)).toEqual({ ok: true, money: 2, hunger: 100 });
  });

  it('takım oyunu oyuncunun ve arkadaşının paslarını ayrı tutar', () => {
    const game = new RecessGame('team', 2, 'mert');
    while (!game.completed) expect(game.pass(game.course[game.leg])?.correct).toBe(true);
    expect(game.score).toBe(4);
    expect(game.partnerPasses).toBe(3);
    expect(game.pass(0)).toBeNull();
    const race = new RecessGame('race', 2, 'mert');
    expect(race.pass(-1)).toBeNull();
    expect(race.pass((race.course[0] + 1) % BATONS.length)).toMatchObject({ correct: false, helped: false });
    expect(race.score).toBe(0);
    expect(race.leg).toBe(1);
    expect(race.rival).toBeLessThanOrEqual(4);
  });

  it('eski kayıtları okur ve yeni arkadaşlık puanlarını kaydeder', () => {
    let raw = JSON.stringify({ version: 1, day: 0, x: 334, z: 0, loc: 'canteen' });
    vi.stubGlobal('localStorage', { getItem: () => raw, setItem: (_: string, value: string) => { raw = value; } });
    const saved = loadSave()!;
    expect(saved.loc).toBe('canteen');
    expect(saved.friendships).toBeUndefined();
    expect(friendLabel(0)).toBe('Henüz tanışmadınız');
    expect(storeSave({ ...saved, friendships: { mert: 4, elif: 6, baran: 200 } })).toBe(true);
    expect(loadSave()?.friendships).toEqual({ mert: 4, elif: 6, baran: 8 });
    expect(friendLabel(loadSave()!.friendships!.elif!)).toBe('Yakın arkadaş');
  });
});
