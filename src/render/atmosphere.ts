import * as THREE from 'three';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const C = (h: number) => new THREE.Color(h);

/** Gün/gece döngüsü: güneş yönü, renk, sis ve gökyüzü saate göre değişir. */
export class Atmosphere {
  readonly hemi = new THREE.HemisphereLight(0xdff4ff, 0x65734a, 2);
  readonly sun = new THREE.DirectionalLight(0xfff0d2, 3.1);
  readonly roomLights = [0, 1].map(() => new THREE.PointLight(0xfff0d0, 0, 26, 1.1));
  private sky = new THREE.Color();
  private tmp = new THREE.Color();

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

  update(minute: number, focus: THREE.Vector3, indoors: boolean): void {
    const h = minute / 60;
    const elev = Math.sin(((h - 6) / 12) * Math.PI);            // gündüz >0
    const day = Math.max(0, Math.min(1, elev * 2.2));
    const dusk = Math.max(0, 1 - Math.abs(elev) * 4) ;         // gün doğumu/batımı
    // Gökyüzü
    this.sky.copy(C(0x0a1226)).lerp(C(0x91c9eb), day).lerp(C(0xf0a070), dusk * 0.55);
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    // Güneş / ay
    const az = ((h - 6) / 12) * Math.PI;
    const dir = new THREE.Vector3(Math.cos(az) * 0.9, Math.max(0.25, Math.abs(elev)) + 0.15, 0.45).normalize();
    this.sun.position.copy(focus).addScaledVector(dir, 70);
    this.sun.target.position.copy(focus);
    this.sun.color.copy(C(0xaec4ff)).lerp(C(0xfff0d2), day).lerp(C(0xffb070), dusk * 0.7);
    this.sun.intensity = indoors ? 0 : lerp(0.55, 3.1, day);
    this.hemi.intensity = indoors ? 0.95 : lerp(0.85, 2.0, day);
    this.hemi.color.copy(C(0x6a7fb0)).lerp(C(0xdff4ff), day);
    this.hemi.groundColor.copy(C(0x1d2a1d)).lerp(C(0x65734a), day);
    void this.tmp;
  }

  /** İç mekan ışıklarını odaya taşır; şehirde söndürür. */
  setRoom(cx: number, cz: number, w: number, d: number, on: boolean): void {
    this.roomLights.forEach((l, i) => {
      l.intensity = on ? 14 : 0;
      l.position.set(cx + (i ? w / 4 : -w / 4), 3.2, cz);
    });
  }
}
