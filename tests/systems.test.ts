import { describe, it, expect } from 'vitest';
import { TrafficSim, signalState, pedestrianWalk, CAR_LEN, CAR_W } from '../src/core/trafficSim';
import { BallSim, shoot } from '../src/core/ball';
import { QuestBoard, generateQuest, levelOf } from '../src/core/quests';

import { LAP_LEN, TOTAL_LEN, makeRacers, pathPoint, stepRacer, PlayerRace, placeOf, prizeFor, racerSpeeds, CHECKPOINTS } from '../src/core/race';
import { LANES, ROOMS, RACE, HOOP, BALL_SPAWN } from '../src/world/layout';
import { seededRandom } from '../src/world/layout';

it('alışverişte farklı fişleri birleştirir ve aynı ürünü bir kez sayar', () => {
  const board = new QuestBoard();
  board.sync(3);
  board.accept('Anne');
  const q = board.quests.Anne;
  const [first, second] = q.items!;
  board.onEvent({ t: 'checkout', items: [first] });
  board.onEvent({ t: 'checkout', items: [first, first] });
  expect(q.progress).toBe(1);
  board.onEvent({ t: 'checkout', items: [second] });
  expect(q.state).toBe('done');
});

describe('Trafik', () => {
  it('araçlar yürüme, koşma ve bisikletten hızlı', () => {
    for (const l of LANES) expect(l.speed).toBeGreaterThan(12);
  });

  it('600 sn: araçlar birbirinin içine girmez, kırmızıda dur çizgisini geçmez, kavşakta çatışma yok', () => {
    const sim = new TrafficSim();
    let minGap = Infinity, redRuns = 0, conflicts = 0, maxV = 0;
    const prevFront = new Map<number, number>();
    for (let i = 0; i < 12000; i++) {
      sim.update(0.05);
      for (const c of sim.cars) {
        maxV = Math.max(maxV, c.v);
        const front = c.s + c.lane.dir * CAR_LEN / 2;
        for (const st of c.lane.stops) {
          const key = c.id * 10 + c.lane.stops.indexOf(st);
          const pf = prevFront.get(key);
          if (pf !== undefined) {
            const before = (st.s - pf) * c.lane.dir, after = (st.s - front) * c.lane.dir;
            if (before >= 0 && after < 0 && signalState(st.signal, sim.t) === 'red') redRuns++;
          }
          prevFront.set(key, front);
        }
        for (const o of sim.cars) {
          if (o === c || o.lane !== c.lane) continue;
          let a = ((o.s - c.s) * c.lane.dir) % 224; if (a < 0) a += 224;
          minGap = Math.min(minGap, a - CAR_LEN);
        }
      }
      const inJ = (c: typeof sim.cars[0]) => { const p = sim.pos(c); return Math.abs(p.x) < 6.5 + CAR_W / 2 && Math.abs(p.z) < 6.5 + CAR_W / 2; };
      const ns = sim.cars.some(c => c.lane.axis === 'z' && inJ(c)), ew = sim.cars.some(c => c.lane.axis === 'x' && inJ(c));
      if (ns && ew) conflicts++;
    }
    expect(minGap).toBeGreaterThan(0.3);
    expect(redRuns).toBe(0);
    expect(conflicts).toBe(0);
    expect(maxV).toBeGreaterThan(13); expect(maxV).toBeLessThanOrEqual(15.5 + 1e-6);
  });

  it('araçlar gerçekten kırmızı ışıkta duruyor ve sonra yeniden kalkıyor', () => {
    const sim = new TrafficSim();
    let stopped = 0, moved = 0;
    for (let i = 0; i < 4000; i++) { sim.update(0.05); for (const c of sim.cars) { if (c.v === 0) stopped++; else moved++; } }
    expect(stopped).toBeGreaterThan(100); expect(moved).toBeGreaterThan(stopped);
  });

  it('yoldaki oyuncunun önünde araç durur (çarpmaz)', () => {
    const sim = new TrafficSim();
    const lane = LANES[0];
    const person = { x: lane.fixed, z: 40, r: 0.4 };
    let hit = false;
    for (let i = 0; i < 6000; i++) {
      sim.update(0.05, [person]);
      for (const c of sim.cars) if (c.lane === lane) { const front = c.s + CAR_LEN / 2; if (front > person.z - 0.4 && c.s - CAR_LEN / 2 < person.z + 0.4 && Math.abs(c.s - person.z) < CAR_LEN / 2 + 0.4) hit = true; }
    }
    expect(hit).toBe(false);
  });

  it('okul geçidinde yaya yeşili yalnızca araç ışığı kırmızıyken yanar', () => {
    for (let t = 0; t < 100; t += 0.25) if (pedestrianWalk(t)) expect(signalState('school', t)).toBe('red');
    expect([...Array(400).keys()].some(i => pedestrianWalk(i * 0.25))).toBe(true);
  });

  it('kavşakta iki yön aynı anda yeşil olmaz', () => {
    for (let t = 0; t < 120; t += 0.1) expect(signalState('junctionNS', t) === 'green' && signalState('junctionEW', t) === 'green').toBe(false);
  });
});

describe('Basketbol', () => {
  const room = ROOMS.sports;
  const sim = () => new BallSim({ cx: room.cx, cz: room.cz, w: room.w, d: room.d }, BALL_SPAWN.x, BALL_SPAWN.z);
  const hoopYaw = (fx: number, fz: number, b: BallSim) => Math.atan2(-(b.hx - fx), -(b.hz - fz));

  function attempt(fx: number, fz: number, yawOff: number, seed: number): boolean {
    const b = sim(); const rng = seededRandom(seed);
    shoot(b, { x: fx, y: 1.7, z: fz }, hoopYaw(fx, fz, b) + yawOff, rng);
    let sc = 0;
    for (let i = 0; i < 400; i++) sc += b.step(0.016);
    return sc > 0;
  }

  it('potaya doğru bakınca: yakından neredeyse hep, uzaktan zorlaşarak sayı olur', () => {
    const rate = (dx: number, dz: number) => { let ok = 0; for (let k = 0; k < 60; k++) if (attempt(room.cx + dx, room.cz + HOOP.z + dz, 0, k + 1)) ok++; return ok / 60; };
    const near = rate(0, 4), mid = rate(2, 5), far = rate(-3, 6), farthest = rate(4, 8);
    expect(near).toBeGreaterThan(0.9); expect(mid).toBeGreaterThan(0.7);
    expect(far).toBeGreaterThan(0.2); expect(far).toBeLessThan(near);
    expect(farthest).toBeLessThan(mid);
  });

  it('küçük nişan hatası (yardım aralığı) hâlâ sayı getirir, büyük hata getirmez', () => {
    let small = 0, big = 0;
    for (let k = 0; k < 40; k++) {
      if (attempt(room.cx + 1, room.cz + HOOP.z + 5, 0.1, k + 7)) small++;
      if (attempt(room.cx + 1, room.cz + HOOP.z + 5, 0.7, k + 7)) big++;
    }
    expect(small).toBeGreaterThan(8); expect(big).toBe(0);
  });

  it('top yere düşünce sekip durur ve odadan çıkmaz', () => {
    const b = sim(); shoot(b, { x: room.cx + 3, y: 1.7, z: room.cz + 3 }, 0.9, seededRandom(3));
    for (let i = 0; i < 3000; i++) b.step(0.016);
    expect(b.s.resting).toBe(true);
    expect(Math.abs(b.s.x - room.cx)).toBeLessThan(room.w / 2); expect(Math.abs(b.s.z - room.cz)).toBeLessThan(room.d / 2);
  });
});

describe('Günlük görevler', () => {
  it('her gün Anne ve Baba farklı görev verir, ardışık günler tekrar etmez', () => {
    for (let d = 0; d < 30; d++) for (const g of ['Anne', 'Baba'] as const) {
      const a = generateQuest(g, d), b = generateQuest(g, d + 1);
      expect(a.kind === b.kind && a.desc === b.desc).toBe(false);
    }
  });
  it('zorluk ve ödül günle birlikte artar (aynı tür için azalmaz)', () => {
    for (const g of ['Anne', 'Baba'] as const) {
      const last: Record<string, { t: number; r: number }> = {};
      for (let d = 0; d < 40; d++) {
        const q = generateQuest(g, d);
        const p = last[q.kind];
        if (p) { expect(q.target).toBeGreaterThanOrEqual(p.t); expect(q.reward).toBeGreaterThanOrEqual(p.r); }
        last[q.kind] = { t: q.target, r: q.reward };
      }
    }
    expect(generateQuest('Baba', 12).reward).toBeGreaterThan(generateQuest('Baba', 0).reward);
    expect(levelOf(10)).toBeGreaterThan(levelOf(0));
  });
  it('görev akışı: kabul → ilerleme → tamamlandı → ödül (bir kez)', () => {
    const b = new QuestBoard(); b.sync(0);
    const q = b.quests.Anne; // gün 0: Anne = buy
    expect(q.kind).toBe('buy');
    b.onEvent({ t: 'checkout', items: q.items! }); expect(q.progress).toBe(0); // henüz kabul edilmedi
    b.accept('Anne');
    b.onEvent({ t: 'checkout', items: q.items! }); expect(q.state).toBe('done');
    expect(b.claim('Anne')).toBe(q.reward); expect(b.claim('Anne')).toBe(0);
  });
  it('yeni günde görevler yenilenir', () => {
    const b = new QuestBoard(); b.sync(0); const d0 = b.quests.Baba.desc; b.accept('Baba'); b.sync(1);
    expect(b.quests.Baba.state).toBe('offered'); expect(b.quests.Baba.desc).not.toBe(d0);
  });
  it('yarış görevi yalnızca yeterli sıra ile tamamlanır', () => {
    const b = new QuestBoard(); b.sync(1); // Baba gün 1: pool[(1+1)%3] = sport; gün 2 -> basket? ; kendi görevini ara
    let day = 0; while (generateQuest('Baba', day).kind !== 'race') day++;
    b.sync(day); b.accept('Baba'); const q = b.quests.Baba;
    b.onEvent({ t: 'race', place: 4 }); expect(q.state).toBe('active');
    b.onEvent({ t: 'race', place: q.rank! }); expect(q.state).toBe('done');
  });
});

describe('Bisiklet yarışı', () => {
  it('pist noktaları pist sınırları içinde ve rakipler bisikletten (12) yavaş', () => {
    for (let s = 0; s < LAP_LEN; s += 1) {
      const p = pathPoint(s, 2.6);
      expect(p.x).toBeGreaterThan(RACE.outer.minX + 0.5); expect(p.x).toBeLessThan(RACE.outer.maxX - 0.5);
      expect(p.z).toBeGreaterThan(RACE.outer.minZ + 0.5); expect(p.z).toBeLessThan(RACE.outer.maxZ - 0.5);
    }
    for (const d of [0, 3, 6, 20]) for (const v of racerSpeeds(d)) expect(v).toBeLessThan(12);
  });
  it('rakipler yarışı bitirir; mükemmel oyuncu (12 b/s) kazanabilir, gün arttıkça rakipler hızlanır', () => {
    const finish = (day: number) => { const rs = makeRacers(day); for (let t = 0; t < 80; t += 0.05) rs.forEach(r => stepRacer(r, 0.05, t)); return rs.map(r => r.finishTime!); };
    const f0 = finish(0), f8 = finish(8);
    expect(f0.every(x => x > 0)).toBe(true);
    expect(Math.min(...f0)).toBeGreaterThan(TOTAL_LEN / 12);       // en iyi rakip bile ideal oyuncudan yavaş
    expect(Math.min(...f8)).toBeLessThan(Math.min(...f0));          // zorluk artar
  });
  it('kontrol noktaları sırayla geçilir, sıralama ve ödül mantıklı', () => {
    const pr = new PlayerRace(); let t = 0, x = -72.5, z = -51.4; 
    expect(pr.progress(x, z)).toBe(0);
    for (let s = 0; s <= TOTAL_LEN + 5; s += 0.5) { const p = pathPoint(s, 0); pr.update(p.x, p.z, (t += 0.04)); }
    expect(pr.passed).toBe(CHECKPOINTS); expect(pr.finishTime).not.toBeNull();
    const racers = makeRacers(0);
    expect(placeOf(100, null, racers)).toBeGreaterThan(0);
    expect(placeOf(TOTAL_LEN, 20, racers.map(r => ({ ...r, finishTime: 30 })))).toBe(1);
    expect(prizeFor(1, 0)).toBeGreaterThan(prizeFor(2, 0)); expect(prizeFor(1, 8)).toBeGreaterThan(prizeFor(1, 0));
  });
});
