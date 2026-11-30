import * as THREE from 'three';

export interface PoseState {
  speed: number;      // yatay hız (birim/sn)
  running: boolean;
  grounded: boolean;
  vy: number;
  riding: boolean;
}

const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });

/**
 * Eklemli voxel karakter: kalça/omuz pivotlu kol ve bacaklar.
 * Ön yüz = +z, sırt çantası -z tarafında.
 */
export class Character {
  readonly group = new THREE.Group();
  private legL: THREE.Group; private legR: THREE.Group;
  private armL: THREE.Group; private armR: THREE.Group;
  private body: THREE.Group; private head: THREE.Group;
  private parts: THREE.Object3D[] = [];
  private phase = 0;
  private t = 0;

  constructor(shirt = 0x3979b9, pants = 0x28364a, skin = 0xe5b88f, hair = 0x49352c, accessory = 'none', gender = 'boy') {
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
    this.body = new THREE.Group(); this.group.add(this.body);
    const shirtM = mat(shirt), pantsM = mat(pants), skinM = mat(skin);
    this.legL = limb(-0.2, 0.8, 0.3, 0.8, pantsM, this.group, mat(0x1c232e));
    this.legR = limb(0.2, 0.8, 0.3, 0.8, pantsM, this.group, mat(0x1c232e));
    box(0.82, 0.95, 0.44, shirtM, 0, 1.28, 0, this.body);
    const bag = box(0.55, 0.7, 0.28, mat(0xd45b42), 0, 1.3, -0.36, this.body);
    this.armL = limb(-0.56, 1.7, 0.26, 0.85, shirtM, this.body, skinM);
    this.armR = limb(0.56, 1.7, 0.26, 0.85, shirtM, this.body, skinM);
    this.head = new THREE.Group(); this.head.position.y = 1.75; this.body.add(this.head);
    box(0.62, 0.62, 0.62, skinM, 0, 0.31, 0, this.head);
    box(0.66, 0.2, 0.66, mat(hair), 0, 0.68, 0, this.head);
    box(0.66, 0.3, 0.14, mat(hair), 0, 0.5, -0.26, this.head);
    box(0.09, 0.09, 0.04, mat(0x1b1b1b), -0.15, 0.34, 0.32, this.head);
    box(0.09, 0.09, 0.04, mat(0x1b1b1b), 0.15, 0.34, 0.32, this.head);
    if (gender === 'girl') { box(0.16,0.72,0.2,mat(hair),-0.31,0.2,-0.02,this.head); box(0.16,0.72,0.2,mat(hair),0.31,0.2,-0.02,this.head); }
    if (accessory === 'cap') box(0.78, 0.16, 0.78, mat(0xe6b94f), 0, 0.78, 0, this.head);
    if (accessory === 'glasses') { box(0.25,0.12,0.05,mat(0x20252b),-0.15,0.37,0.35,this.head); box(0.25,0.12,0.05,mat(0x20252b),0.15,0.37,0.35,this.head); }
    if (accessory === 'headphones') { const band=new THREE.Mesh(new THREE.TorusGeometry(.36,.06,8,18,Math.PI),mat(0x313b4a)); band.position.y=.48; this.head.add(band); }
    this.parts = [this.legL, this.legR, this.armL, this.armR, this.head, bag, this.body.children[0]];
  }

  /** Birinci şahıs kamerada gövdeyi gizler. */
  setBodyVisible(v: boolean): void { this.group.visible = v; }

  update(dt: number, s: PoseState): void {
    this.t += dt;
    const k = 1 - Math.exp(-16 * dt);
    let legA = 0, armA = 0, lean = 0, bob = 0;
    const moving = s.speed > 0.4;
    if (s.riding) {
      this.legL.rotation.x += (-1.0 + Math.sin(this.phase) * 0.35 - this.legL.rotation.x) * k;
      this.legR.rotation.x += (-1.0 - Math.sin(this.phase) * 0.35 - this.legR.rotation.x) * k;
      this.armL.rotation.x += (-1.15 - this.armL.rotation.x) * k;
      this.armR.rotation.x += (-1.15 - this.armR.rotation.x) * k;
      this.phase += dt * s.speed * 1.1;
      this.body.rotation.x += (0.18 - this.body.rotation.x) * k;
      this.body.position.y += (0 - this.body.position.y) * k;
      return;
    }
    if (!s.grounded) {
      // Havada: kollar yukarı, bacaklar hafif açık
      this.legL.rotation.x += ((s.vy > 0 ? -0.7 : -0.25) - this.legL.rotation.x) * k;
      this.legR.rotation.x += ((s.vy > 0 ? 0.35 : 0.25) - this.legR.rotation.x) * k;
      this.armL.rotation.x += (-2.5 - this.armL.rotation.x) * k;
      this.armR.rotation.x += (-2.5 - this.armR.rotation.x) * k;
      this.body.rotation.x += (0 - this.body.rotation.x) * k;
      return;
    }
    if (moving) {
      this.phase += dt * s.speed * (s.running ? 1.55 : 1.9);
      legA = (s.running ? 0.95 : 0.6) * Math.min(1, s.speed / 4);
      armA = legA * 0.9;
      lean = s.running ? 0.22 : 0.05;
      bob = Math.abs(Math.sin(this.phase)) * (s.running ? 0.1 : 0.05);
    } else {
      armA = 0.04 * Math.sin(this.t * 2);          // nefes alma / bekleme
      bob = 0.012 * Math.sin(this.t * 2);
    }
    const sw = Math.sin(this.phase);
    this.legL.rotation.x += (sw * legA - this.legL.rotation.x) * k;
    this.legR.rotation.x += (-sw * legA - this.legR.rotation.x) * k;
    this.armL.rotation.x += (-sw * armA - this.armL.rotation.x) * k;
    this.armR.rotation.x += (sw * armA - this.armR.rotation.x) * k;
    this.body.rotation.x += (lean - this.body.rotation.x) * k;
    this.body.position.y += (bob - this.body.position.y) * k;
    this.head.rotation.x += ((moving ? -lean * 0.8 : Math.sin(this.t * 0.7) * 0.03) - this.head.rotation.x) * k;
  }
}
