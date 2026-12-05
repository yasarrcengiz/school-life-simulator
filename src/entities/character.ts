import * as THREE from 'three';

export interface PoseState {
  speed: number;      // yatay hız (birim/sn)
  running: boolean;
  grounded: boolean;
  vy: number;
  riding: boolean;
  seated?: boolean;
  holdingBall?: boolean;
}

export type Gender = 'boy' | 'girl' | 'other';
export type OutfitStyle = 'tshirt' | 'hoodie' | 'uniform' | 'dress' | 'varsity';
export type HairStyle = 'short' | 'long' | 'ponytail';
export type CharacterModel = 'classic' | 'round' | 'sport';
export type Shoes = 'school' | 'sneakers' | 'boots';
export type Backpack = 'red' | 'blue' | 'none';

export interface Appearance {
  name: string;
  gender: Gender;
  shirt: number; pants: number; skin: number; hair: number;
  style: OutfitStyle; hairStyle: HairStyle;
  model: CharacterModel; shoes: Shoes; backpack: Backpack;
  accessory: string;           // none | cap | glasses | headphones | bow | medal
}

export const DEFAULT_APPEARANCE: Appearance = {
  name: 'Öğrenci', gender: 'boy', shirt: 0x3979b9, pants: 0x28364a, skin: 0xe5b88f, hair: 0x49352c,
  style: 'tshirt', hairStyle: 'short', accessory: 'none', model: 'classic', shoes: 'school', backpack: 'red'
};

const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });

/**
 * Eklemli voxel karakter: kalça/omuz pivotlu kol ve bacaklar.
 * Ön yüz = +z, sırt çantası -z tarafında. Oturma pozu: bacaklar öne, kollar dinlenir.
 */
export class Character {
  readonly group = new THREE.Group();
  private legL: THREE.Group; private legR: THREE.Group;
  private armL: THREE.Group; private armR: THREE.Group;
  private body: THREE.Group; private head: THREE.Group;
  private phase = 0;
  private stride = 0;
  private sway = 0;
  private t = 0;

  constructor(a: Partial<Appearance> = {}) {
    const ap = { ...DEFAULT_APPEARANCE, ...a };
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => {
      const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; parent.add(me); return me;
    };
    const limb = (x: number, y: number, w: number, h: number, m: THREE.Material, parent: THREE.Object3D, tip?: THREE.Material) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y, 0); parent.add(pivot);
      box(w, h, w * 1.05, m, 0, -h / 2, 0, pivot);
      if (tip) box(w * 1.02, h * 0.22, w * 1.07, tip, 0, -h * 0.89, 0, pivot);
      return pivot;
    };
    const skinM = mat(ap.skin), hairM = mat(ap.hair);
    const style = ap.style;
    const shirtColor = style === 'uniform' ? 0xf1f1ee : ap.shirt;
    const shirtM = mat(shirtColor), accentM = mat(ap.shirt);
    this.body = new THREE.Group(); this.group.add(this.body);

    const shoe = { school: 0x1c232e, sneakers: 0xf1e9d0, boots: 0x8b6447 }[ap.shoes];
    const shoeM = mat(shoe);
    const trouser = mat(ap.pants);
    this.legL = limb(-0.2, 0.8, 0.3, 0.8, trouser, this.group, shoeM);
    this.legR = limb(0.2, 0.8, 0.3, 0.8, trouser, this.group, shoeM);
    if (ap.shoes !== 'school') for (const leg of [this.legL, this.legR]) {
      box(0.31, ap.shoes === 'boots' ? 0.22 : 0.13, 0.39, shoeM, 0, -0.67, 0.042, leg);
      if (ap.shoes === 'sneakers') box(0.32, 0.055, 0.405, mat(0x4f8199), 0, -0.75, 0.042, leg);
    }
    const wide = (style === 'hoodie' ? 0.9 : 0.82) * (ap.model === 'sport' ? 1.08 : ap.model === 'round' ? 0.96 : 1);
    box(wide, 0.95, style === 'hoodie' ? 0.5 : 0.44, shirtM, 0, 1.28, 0, this.body);
    if (style === 'uniform') {
      box(0.86, 0.62, 0.48, accentM, 0, 1.12, 0, this.body);                       // yelek
      box(0.12, 0.4, 0.05, mat(0x1d2330), 0, 1.45, 0.25, this.body);              // kravat
    }
    if (style === 'hoodie') box(0.7, 0.3, 0.34, shirtM, 0, 1.72, -0.28, this.body); // kapüşon
    if (style === 'varsity') {
      box(0.05, 0.9, 0.04, mat(0xf3e7c8), 0, 1.28, 0.23, this.body);
      box(0.18, 0.18, 0.04, mat(0xffd16b), 0.23, 1.54, 0.24, this.body);
    }
    if (style === 'dress') box(1.0, 0.5, 0.62, accentM, 0, 0.86, 0, this.body);     // etek
    if (ap.backpack !== 'none') box(0.55, 0.7, 0.28, mat(ap.backpack === 'blue' || style === 'uniform' ? 0x2e4a75 : 0xd45b42), 0, 1.3, -0.36, this.body);
    const sleeve = style === 'varsity' ? mat(0xf3e7c8) : style === 'uniform' ? shirtM : accentM;
    this.armL = limb(-0.56, 1.7, 0.26, 0.85, sleeve, this.body, skinM);
    this.armR = limb(0.56, 1.7, 0.26, 0.85, sleeve, this.body, skinM);

    this.head = new THREE.Group(); this.head.position.y = 1.75; this.body.add(this.head);
    if (ap.model === 'round') this.head.scale.set(1.12, 0.96, 1.08);
    if (ap.model === 'sport') this.head.scale.set(0.95, 1.04, 0.96);
    box(0.62, 0.62, 0.62, skinM, 0, 0.31, 0, this.head);
    // Saç stilleri
    box(0.66, 0.2, 0.66, hairM, 0, 0.68, 0, this.head);
    box(0.66, 0.3, 0.14, hairM, 0, 0.5, -0.26, this.head);
    if (ap.hairStyle === 'long') { box(0.16, 0.72, 0.22, hairM, -0.31, 0.2, -0.02, this.head); box(0.16, 0.72, 0.22, hairM, 0.31, 0.2, -0.02, this.head); box(0.66, 0.6, 0.16, hairM, 0, 0.3, -0.3, this.head); }
    if (ap.hairStyle === 'ponytail') { box(0.2, 0.5, 0.2, hairM, 0, 0.35, -0.42, this.head); box(0.14, 0.3, 0.14, hairM, 0, 0.0, -0.44, this.head); }
    // Yüz
    box(0.09, 0.09, 0.04, mat(0x1b1b1b), -0.15, 0.34, 0.32, this.head);
    box(0.09, 0.09, 0.04, mat(0x1b1b1b), 0.15, 0.34, 0.32, this.head);
    box(0.14, 0.04, 0.04, mat(0xb86a5a), 0, 0.15, 0.32, this.head);
    // Aksesuarlar
    switch (ap.accessory) {
      case 'medal':
        box(0.09, 0.32, 0.06, mat(0x447ba8), 0, 1.51, 0.28, this.body);
        box(0.23, 0.23, 0.07, mat(0xf0ba42), 0, 1.29, 0.29, this.body);
        break;
      case 'cap': box(0.7, 0.16, 0.7, mat(0xe6b94f), 0, 0.76, 0, this.head); box(0.5, 0.06, 0.36, mat(0xc99a2f), 0, 0.68, 0.48, this.head); break;
      case 'glasses': box(0.25, 0.13, 0.05, mat(0x20252b), -0.15, 0.36, 0.35, this.head); box(0.25, 0.13, 0.05, mat(0x20252b), 0.15, 0.36, 0.35, this.head); box(0.08, 0.04, 0.05, mat(0x20252b), 0, 0.38, 0.35, this.head); break;
      case 'headphones': {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 18, Math.PI), mat(0x313b4a)); band.position.y = 0.5; this.head.add(band);
        box(0.12, 0.28, 0.28, mat(0x313b4a), -0.36, 0.3, 0, this.head); box(0.12, 0.28, 0.28, mat(0x313b4a), 0.36, 0.3, 0, this.head); break;
      }
      case 'bow': box(0.3, 0.2, 0.12, mat(0xe0508a), 0.22, 0.74, 0.16, this.head); box(0.1, 0.1, 0.12, mat(0xb03068), 0.22, 0.74, 0.18, this.head); break;
      default: break;
    }
  }

  dispose(): void {
    const materials = new Set<THREE.Material>();
    this.group.traverse(node => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        materials.add(node.material as THREE.Material);
      }
    });
    materials.forEach(material => material.dispose());
  }

  /** Birinci şahıs kamerada gövdeyi gizler. */
  setBodyVisible(v: boolean): void { this.group.visible = v; }

  update(dt: number, s: PoseState): void {
    this.t += dt;
    const k = 1 - Math.exp(-16 * dt);
    const ease = 1 - Math.exp(-8 * dt);
    this.stride += (Math.min(1, s.speed / 4.2) - this.stride) * ease;
    this.sway += ((s.grounded && !s.seated && !s.riding ? this.stride : 0) - this.sway) * ease;
    const cadence = Math.sin(this.phase);
    this.body.rotation.z = cadence * this.sway * 0.048;
    this.head.rotation.z = -this.body.rotation.z * 0.61;
    const to = (g: THREE.Group, v: number) => { g.rotation.x += (v - g.rotation.x) * k; };
    if (s.seated) {
      to(this.legL, -1.5); to(this.legR, -1.5);
      to(this.armL, -0.35 + Math.sin(this.t * 1.5) * 0.03); to(this.armR, -0.35);
      this.body.rotation.x += (0 - this.body.rotation.x) * k;
      this.body.position.y += (0 - this.body.position.y) * k;
      this.head.rotation.x += (Math.sin(this.t * 0.7) * 0.04 - this.head.rotation.x) * k;
      return;
    }
    let legA = 0, armA = 0, lean = 0, bob = 0;
    const moving = this.stride > 0.08;
    if (s.riding) {
      to(this.legL, -1.0 + Math.sin(this.phase) * 0.35); to(this.legR, -1.0 - Math.sin(this.phase) * 0.35);
      to(this.armL, -1.15); to(this.armR, -1.15);
      this.phase += dt * s.speed * 1.1;
      this.body.rotation.x += (0.18 - this.body.rotation.x) * k;
      this.body.position.y += (0 - this.body.position.y) * k;
      return;
    }
    if (!s.grounded) {
      to(this.legL, s.vy > 0 ? -0.7 : -0.25); to(this.legR, s.vy > 0 ? 0.35 : 0.25);
      to(this.armL, s.holdingBall ? -2.2 : -2.5); to(this.armR, s.holdingBall ? -2.2 : -2.5);
      this.body.rotation.x += (0 - this.body.rotation.x) * k;
      return;
    }
    if (moving) {
      this.phase += dt * (s.running ? 10.2 : 7.6) * Math.max(0.35, this.stride);
      legA = (s.running ? 0.94 : 0.58) * this.stride;
      armA = legA * 0.9;
      lean = s.running ? 0.22 : 0.05;
      bob = (1 - Math.cos(this.phase * 2)) * 0.5 * this.stride * (s.running ? 0.14 : 0.055);
    } else {
      armA = 0.04 * Math.sin(this.t * 2);
      bob = 0.012 * Math.sin(this.t * 2);
    }
    const sw = Math.sin(this.phase);
    const lift = (phase: number) => Math.max(0, phase) ** 2 * this.stride * (s.running ? 0.18 : 0.09);
    to(this.legL, sw * legA - lift(sw)); to(this.legR, -sw * legA - lift(-sw));
    if (s.holdingBall) { to(this.armL, -1.25); to(this.armR, -1.25); }   // top iki elde
    else { to(this.armL, -sw * armA); to(this.armR, sw * armA); }
    this.body.rotation.x += (lean - this.body.rotation.x) * k;
    this.body.position.y += (bob - this.body.position.y) * k;
    this.head.rotation.x += ((moving ? -lean * 0.8 : Math.sin(this.t * 0.7) * 0.03) - this.head.rotation.x) * k;
  }
}
