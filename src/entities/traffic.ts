import * as THREE from 'three';
import type { Box } from '../core/collision';
import { CAR_LEN, CAR_W, Obstacle, SimCar, TrafficSim } from '../core/trafficSim';

interface CarView { sim: SimCar; g: THREE.Group; box: Box; prevV: number; tail: THREE.MeshStandardMaterial }

/** Trafik: simülasyon (core/trafficSim) + araç modelleri. Araçlar ışıklarda durur, yayalara frenler. */
export class Traffic {
  readonly group = new THREE.Group();
  readonly sim = new TrafficSim();
  readonly cars: CarView[] = [];

  constructor() {
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x9bc8d8, roughness: 0.25, metalness: 0.12 });
    const colors = [0x3d79b5, 0xe1b34c, 0xeeeeea, 0x4a555f, 0xc95d4c, 0x5d9a72, 0x8d75b7, 0x2f9aa6, 0xd77a2e, 0x6a8fd0, 0xb23a48, 0x8aa05a];
    const head = new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xfff2b0, emissiveIntensity: 1 });
    this.sim.cars.forEach((sc, i) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(CAR_W, 0.72, CAR_LEN), new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.55 }));
      body.position.y = 0.72; body.castShadow = true; g.add(body);
      const schoolBus = i === 9;
      if (schoolBus) { body.scale.y = 1.58; body.position.y = 0.89; }
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(schoolBus ? 1.82 : 1.6, schoolBus ? 0.95 : 0.7, schoolBus ? CAR_LEN * 0.87 : 1.9), glass);
      cabin.position.set(0, schoolBus ? 1.72 : 1.4, -0.15); cabin.castShadow = true; g.add(cabin);
      for (const wx of [-1, 1]) for (const wz of [-1.25, 1.25]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), wheelMat);
        wh.rotation.z = Math.PI / 2; wh.position.set(wx, 0.38, wz); g.add(wh);
      }
      const tail = new THREE.MeshStandardMaterial({ color: 0xa01010, emissive: 0xff1010, emissiveIntensity: 0.15 });
      for (const hx of [-0.7, 0.7]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.06), head); l.position.set(hx, 0.8, CAR_LEN / 2); g.add(l);
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.06), tail); t.position.set(hx, 0.8, -CAR_LEN / 2); g.add(t);
      }
      const ln = sc.lane;
      g.rotation.y = ln.axis === 'z' ? (ln.dir === 1 ? 0 : Math.PI) : (ln.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
      this.group.add(g);
      this.cars.push({ sim: sc, g, box: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, bottom: 0, top: 1.9 }, prevV: 0, tail });
    });
    this.sync();
  }

  private sync(): void {
    for (const c of this.cars) {
      const p = this.sim.pos(c.sim);
      c.g.position.set(p.x, 0, p.z);
      const alongZ = c.sim.lane.axis === 'z';
      const hw = (alongZ ? CAR_W : CAR_LEN) / 2, hd = (alongZ ? CAR_LEN : CAR_W) / 2;
      c.box.minX = p.x - hw; c.box.maxX = p.x + hw; c.box.minZ = p.z - hd; c.box.maxZ = p.z + hd;
      c.tail.emissiveIntensity = c.sim.v < c.prevV - 0.01 || c.sim.v === 0 ? 2.2 : 0.15;
      c.prevV = c.sim.v;
    }
  }

  update(dt: number, obstacles: Obstacle[] = []): void {
    this.sim.update(dt, obstacles);
    this.sync();
  }
}
