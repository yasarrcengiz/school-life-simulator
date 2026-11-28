import * as THREE from 'three';

/** Bisiklet: ön yüz +z. Tekerlekler sürüş hızıyla döner. */
export class Bike {
  readonly group = new THREE.Group();
  private wheels: THREE.Group[] = [];

  constructor() {
    const tire = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.85 });
    const frame = new THREE.MeshStandardMaterial({ color: 0xd94f45, roughness: 0.5 });
    for (const z of [-0.78, 0.78]) {
      const w = new THREE.Group(); w.position.set(0, 0.48, z);
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 18), tire);
      t.rotation.y = Math.PI / 2; t.castShadow = true; w.add(t);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.8, 0.04), frame);
      w.add(spoke);
      this.group.add(w); this.wheels.push(w);
    }
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r = 0.055) => {
      const d = new THREE.Vector3().subVectors(b, a);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), frame);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      m.castShadow = true; this.group.add(m);
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const A = V(0, 0.55, -0.78), B = V(0, 0.55, 0.78), C = V(0, 1.05, -0.15), D = V(0, 1.05, 0.25);
    bar(A, C); bar(C, B); bar(C, D); bar(D, A);
    bar(D, V(0, 1.25, 0.48)); bar(V(0, 1.25, 0.48), V(0, 1.25, 0.68), 0.07);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.5), tire);
    seat.position.set(0, 1.1, -0.3); this.group.add(seat);
  }

  spin(dist: number): void { for (const w of this.wheels) w.rotation.x += dist / 0.42; }
}
