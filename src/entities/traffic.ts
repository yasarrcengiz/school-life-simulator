import * as THREE from 'three';
import { LANE_X } from '../world/layout';
import type { Box } from '../core/collision';

interface Car { g: THREE.Group; dir: 1 | -1; speed: number; box: Box }

const LOOP = 112;
const CAR_W = 2.05, CAR_L = 4;

/** Sağdan trafik: her şeritte sabit hız, araçlar birbirinin içinden geçmez. */
export class Traffic {
  readonly group = new THREE.Group();
  readonly cars: Car[] = [];

  constructor() {
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x9bc8d8, roughness: 0.25, metalness: 0.12 });
    const colors = [0x3d79b5, 0xe1b34c, 0xeeeeea, 0x4a555f, 0xc95d4c, 0x5d9a72, 0x8d75b7, 0x2f9aa6];
    for (let i = 0; i < 8; i++) {
      const dir: 1 | -1 = i % 2 ? 1 : -1;
      const lane = Math.floor(i / 2);
      const speed = dir === 1 ? 6.5 : 7.5;
      const z = -100 + lane * 56 + (dir === 1 ? 14 : 0);
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(CAR_W, 0.72, CAR_L), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.55 }));
      body.position.y = 0.72; body.castShadow = true; g.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 1.9), glass);
      cabin.position.set(0, 1.4, -0.15); cabin.castShadow = true; g.add(cabin);
      for (const wx of [-1, 1]) for (const wz of [-1.25, 1.25]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), wheelMat);
        wh.rotation.z = Math.PI / 2; wh.position.set(wx, 0.38, wz); g.add(wh);
      }
      const head = new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xfff2b0, emissiveIntensity: 1 });
      for (const hx of [-0.7, 0.7]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.06), head); l.position.set(hx, 0.8, CAR_L / 2); g.add(l);
      }
      g.rotation.y = dir === 1 ? 0 : Math.PI;
      const x = dir === 1 ? -LANE_X : LANE_X;
      g.position.set(x, 0, z);
      this.group.add(g);
      this.cars.push({ g, dir, speed, box: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, bottom: 0, top: 1.9 } });
    }
    this.syncBoxes();
  }

  private syncBoxes(): void {
    for (const c of this.cars) {
      const p = c.g.position;
      c.box.minX = p.x - CAR_W / 2; c.box.maxX = p.x + CAR_W / 2;
      c.box.minZ = p.z - CAR_L / 2; c.box.maxZ = p.z + CAR_L / 2;
    }
  }

  update(dt: number): void {
    for (const c of this.cars) {
      c.g.position.z += c.dir * c.speed * dt;
      if (c.g.position.z > LOOP) c.g.position.z = -LOOP;
      if (c.g.position.z < -LOOP) c.g.position.z = LOOP;
    }
    this.syncBoxes();
  }
}
