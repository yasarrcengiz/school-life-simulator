import { describe, it, expect } from 'vitest';
import { CollisionWorld, PLAYER_HEIGHT } from '../src/core/collision';

const R = 0.4;

describe('CollisionWorld', () => {
  it('duvara çarpınca durur ve içinden geçemez', () => {
    const w = new CollisionWorld();
    w.addBox(0, 5, 10, 0.35, 4);
    const p = w.move(0, 0, 0, 0, 10, R);
    expect(p.z).toBeLessThan(5 - 0.175 - R + 1e-3);
    expect(p.hit).toBe(true);
  });

  it('çok hızlı hareketle (tünelleme) ince duvarı geçemez', () => {
    const w = new CollisionWorld();
    w.addBox(0, 5, 10, 0.2, 4);
    let z = 0;
    for (let i = 0; i < 200; i++) z = w.move(0, z, 0, 0, 3, R).z; // adım başına 3 birim
    expect(z).toBeLessThan(5);
  });

  it('duvar boyunca kayar (sliding)', () => {
    const w = new CollisionWorld();
    w.addBox(0, 5, 20, 0.35, 4);
    const p = w.move(0, 4, 0, 3, 3, R);
    expect(p.x).toBeGreaterThan(2.5);          // x ekseninde ilerlemeye devam etti
    expect(p.z).toBeLessThan(5 - 0.175 - R + 1e-3); // z'de duvarda kaldı
  });

  it('köşede takılmaz, dışarı itilir', () => {
    const w = new CollisionWorld();
    w.addBox(5, 5, 2, 2, 3);
    const p = w.move(3.2, 3.2, 0, 1, 1, R);
    expect(w.collidesAt(p.x, p.z, 0, R - 0.01)).toBe(false);
  });

  it('merkezi kutunun içine düşen oyuncu dışarı çıkarılır', () => {
    const w = new CollisionWorld();
    w.addBox(0, 0, 4, 4, 3);
    const p = w.move(0.5, 0.2, 0, 0, 0.01, R);
    expect(w.collidesAt(p.x, p.z, 0, R - 0.01)).toBe(false);
  });

  it('alçak kutuya (<= 0.35) basamak olarak çıkılır, yüksek kutu engeldir', () => {
    const w = new CollisionWorld();
    w.addBox(0, 5, 4, 4, 0.3);
    w.addBox(10, 5, 4, 4, 1.0);
    expect(w.collidesAt(0, 5, 0, R)).toBe(false);
    expect(w.groundAt(0, 5, 0, R)).toBeCloseTo(0.3);
    expect(w.collidesAt(10, 5, 0, R)).toBe(true);
    // zıplayınca (y=0.7) yüksek kutunun üstüne inilebilir
    expect(w.collidesAt(10, 5, 0.7, R)).toBe(false);
    expect(w.groundAt(10, 5, 0.7, R)).toBeCloseTo(1.0);
  });

  it('tavan (havadaki kutu) oyuncuyu engellemez ama ışını durdurur', () => {
    const w = new CollisionWorld();
    w.addBox(0, 0, 20, 20, 0.2, 3.86);
    expect(w.collidesAt(0, 0, 0, R)).toBe(false);
    expect(w.collidesAt(0, 0, 1.4, R)).toBe(false); // zıplarken bile (1.4 + boy < 3.86)
    expect(PLAYER_HEIGHT + 1.4).toBeLessThan(3.86);
    const t = w.raycast(0, 2, 0, 0, 1, 0, 10);
    expect(t).toBeCloseTo(1.86, 1);
  });

  it('ışın duvarda durur, boş alanda tam mesafe döner', () => {
    const w = new CollisionWorld();
    w.addBox(0, 6, 10, 0.4, 4);
    expect(w.raycast(0, 2, 0, 0, 0, 1, 20)).toBeCloseTo(5.8, 1);
    expect(w.raycast(0, 2, 0, 1, 0, 0, 20)).toBe(20);
  });
});
