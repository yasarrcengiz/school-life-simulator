import * as THREE from 'three';
import type { Weather } from '../core/adventure';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const C = (h: number) => new THREE.Color(h);
const nightSky = C(0x0a1226), daySky = C(0x91c9eb), sunset = C(0xf0a070), overcast = C(0x8c9fb4);
const moon = C(0xaec4ff), daySun = C(0xfff0d2), duskSun = C(0xffb070);
const nightHemi = C(0x6a7fb0), dayHemi = C(0xdff4ff), nightGround = C(0x1d2a1d), dayGround = C(0x65734a);

/** Gün/gece döngüsü: güneş yönü, renk, sis ve gökyüzü saate göre değişir. */
export class Atmosphere {
  readonly hemi = new THREE.HemisphereLight(0xdff4ff, 0x65734a, 2);
  readonly sun = new THREE.DirectionalLight(0xfff0d2, 3.1);
  readonly roomLights = [0, 1].map(() => new THREE.PointLight(0xfff0d0, 0, 26, 1.1));
  private sky = new THREE.Color();
  private dir = new THREE.Vector3();

  constructor(private scene: THREE.Scene, shadowSize: number) {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    const c = this.sun.shadow.camera;
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 160;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.hemi, this.sun, this.sun.target, ...this.roomLights);
    scene.fog = new THREE.Fog(0x91c9eb, 90, 300);
    scene.background = this.sky;
  }

  update(minute: number, focus: THREE.Vector3, indoors: boolean, weather: Weather = 'clear'): void {
    const h = minute / 60;
    const elev = Math.sin(((h - 6) / 12) * Math.PI);            // gündüz >0
    const day = Math.max(0, Math.min(1, elev * 2.2));
    const dusk = Math.max(0, 1 - Math.abs(elev) * 4) ;         // gün doğumu/batımı
    // Gökyüzü
    this.sky.copy(nightSky).lerp(daySky, day).lerp(sunset, dusk * 0.55);
    if (!indoors && weather !== 'clear') this.sky.lerp(overcast, day * 0.43);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky); fog.far = indoors || weather === 'clear' ? 300 : 180;
    // Güneş / ay
    const az = ((h - 6) / 12) * Math.PI;
    const dir = this.dir.set(Math.cos(az) * 0.9, Math.max(0.25, Math.abs(elev)) + 0.15, 0.45).normalize();
    this.sun.position.copy(focus).addScaledVector(dir, 70);
    this.sun.target.position.copy(focus);
    this.sun.color.copy(moon).lerp(daySun, day).lerp(duskSun, dusk * 0.7);
    this.sun.intensity = indoors ? 0 : lerp(0.55, 3.1, day) * (weather === 'clear' ? 1 : 0.69);
    this.hemi.intensity = indoors ? 0.95 : lerp(0.85, 2.0, day);
    this.hemi.color.copy(nightHemi).lerp(dayHemi, day);
    this.hemi.groundColor.copy(nightGround).lerp(dayGround, day);
  }

  /** İç mekan ışıklarını odaya taşır; şehirde söndürür. */
  setRoom(cx: number, cz: number, w: number, d: number, on: boolean): void {
    this.roomLights.forEach((l, i) => {
      l.intensity = on ? 14 : 0;
      l.position.set(cx + (i ? w / 4 : -w / 4), 3.2, cz);
    });
  }
}
