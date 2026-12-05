import * as THREE from 'three';
import { Bike } from '../entities/bike';
import { Character } from '../entities/character';
import { BUS_STOPS, CLEANUP_SPOTS, GARDEN_PLOTS, OUTDOOR, OUTDOOR_SOLIDS, TREASURES, TREASURE_IDS } from '../world/district';
import { seededRandom } from '../world/layout';
import type { AdventureSave, Weather } from '../core/adventure';
import { Batch, colorMat } from './materials';

const cube = new THREE.BoxGeometry(1, 1, 1);
function block(group: THREE.Group, x: number, y: number, z: number, w: number, h: number, d: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(cube, colorMat(color));
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d); group.add(mesh);
  return mesh;
}

function animal(kind: 'cat' | 'dog' | 'rabbit' | 'duck', color: number): THREE.Group {
  const group = new THREE.Group();
  const bird = kind === 'duck';
  const size = kind === 'dog' ? 1.12 : kind === 'cat' ? 0.83 : 0.72;
  block(group, 0, 0.54, 0, 0.53, 0.47, 0.95, color);
  block(group, 0, 0.77, 0.48, 0.5, 0.45, 0.43, color);
  block(group, 0, 0.68, 0.72, 0.31, 0.17, 0.17, bird ? 0xec9c4a : 0xe6c7a2);
  if (!bird) {
    for (const x of [-0.17, 0.17]) {
      const ear = block(group, x, 1.06, 0.48, 0.15, kind === 'rabbit' ? 0.44 : 0.21, 0.14, color);
      ear.rotation.z = x * 1.5;
      for (const z of [-0.28, 0.32]) block(group, x, 0.2, z, 0.15, 0.39, 0.15, color);
    }
  }
  for (const x of [-0.13, 0.13]) block(group, x, 0.81, 0.709, 0.073, 0.09, 0.045, 0x263845);
  if (kind !== 'duck') block(group, 0, 0.69, -0.54, 0.13, 0.15, 0.48, color).rotation.x = 0.5;
  group.scale.setScalar(size);
  return group;
}

export class DistrictScene {
  readonly group = new THREE.Group();
  readonly homePet = new THREE.Group();
  readonly wheel = new THREE.Group();
  private cabins: THREE.Group[] = [];
  private creatures: { group: THREE.Group; x: number; z: number; radius: number }[] = [];
  private birds: THREE.Group[] = [];
  private treasures = new Map(TREASURE_IDS.map(id => [id, new THREE.Group()]));
  private plants: { flower: THREE.Group; tree: THREE.Group }[] = [];
  private litter: THREE.Mesh[] = [];
  private kite = new THREE.Group();
  private festival = new THREE.Group();
  private cycle = new THREE.Group();
  private cyclist = new Character({ name: 'Bisikletli', shirt: 0x588bbf, style: 'hoodie', accessory: 'cap' });
  private cycleBike = new Bike();
  private pets = { cat: animal('cat', 0xc98553), dog: animal('dog', 0x986d46) };

  constructor() {
    const b = new Batch();
    const white = colorMat(0xf8ebcb);
    const noShadow = { cast: false, receive: false };
    for (const area of Object.values(OUTDOOR)) {
      b.box(area.x, 0, area.z, area.w, 0.037, area.d, colorMat(area.color), noShadow);
      b.box(area.x, 0.04, area.z - area.d / 2 + 0.5, area.w - 1, 0.018, 0.22, white, noShadow);
      b.box(area.x, 0.04, area.z + area.d / 2 - 0.5, area.w - 1, 0.018, 0.22, white, noShadow);
      for (const x of [-1, 1]) b.box(area.x + x * (area.w / 2 - 0.5), 0.04, area.z, 0.22, 0.018, area.d - 1, white, noShadow);
    }
    for (const prop of OUTDOOR_SOLIDS) b.box(prop.x, 0, prop.z, prop.w, prop.h, prop.d, colorMat(prop.color));
    const bikeMat = colorMat(0x519a99);
    for (const side of [-1, 1]) {
      for (const dir of [-1, 1]) {
        b.box(side * 9.5, 0.003, dir * 65, 1.7, 0.025, 107, bikeMat, noShadow);
        b.box(dir * 65, 0.004, side * 9.5, 106, 0.028, 1.6, bikeMat, noShadow);
      }
      for (let i = 14; i < 120; i += 7) {
        b.box(side * 9.5, 0.034, side * i, 0.13, 0.012, 2.1, white, noShadow);
        b.box(side * i, 0.035, -side * 9.5, 2.1, 0.012, 0.13, white, noShadow);
      }
    }
    b.box(65, 0.05, -51, 29, 0.019, 0.19, white, noShadow);
    b.box(28, 0.05, -58, 22, 0.019, 0.17, white, noShadow);
    b.box(28, 2.68, -66.65, 2.3, 0.86, 0.15, white);
    b.box(65, 2.3, -61.4, 7.8, 0.16, 0.52, white);
    b.box(43, 0.05, 83.5, 12, 0.03, 7.8, colorMat(0x68a9bd), noShadow);
    b.box(-46, 3, 33.5, 5, 0.25, 2.2, colorMat(0xf2c36f));
    for (const x of [-48.1, -43.9]) b.box(x, 0, 33.5, 0.28, 3, 0.3, colorMat(0x8d6549));
    for (const stop of BUS_STOPS) {
      b.box(stop.x + 1.45, 0, stop.z, 0.12, 2.8, 0.12, colorMat(0x516f81));
      b.box(stop.x + 1.45, 2.35, stop.z, 0.63, 0.4, 0.16, colorMat(0xf5d16b));
    }
    for (const plot of GARDEN_PLOTS) b.box(plot.x, 0.04, plot.z, 2.3, 0.05, 1.8, colorMat(0x8e5d45), noShadow);
    for (const [i, x] of [-39.2, -38, -36.8].entries()) b.box(x, 0.02, 29, 0.75, 0.7, 0.65, colorMat([0x4f88be, 0x439477, 0xe2a345][i]));
    b.build(this.group);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.16, 6, 36), colorMat(0xffcc66));
    this.wheel.add(rim);
    this.wheel.position.set(-58, 6.2, 81);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const x = Math.sin(angle) * 5, y = Math.cos(angle) * 5;
      block(this.wheel, x / 2, y / 2, 0, 0.11, 5, 0.12, 0xf3ded0).rotation.z = -angle;
      const cabin = new THREE.Group();
      block(cabin, 0, -0.48, 0.26, 1.25, 0.72, 0.92, [0xdf8582, 0x74bfd5, 0x8fc37a, 0xe3b465][i % 4]);
      cabin.position.set(x, y, 0); this.wheel.add(cabin); this.cabins.push(cabin);
    }
    this.group.add(this.wheel);
    for (let flag = 0; flag < 7; flag++) {
      const panel = block(this.festival, -49 + flag, 2.9 - Math.sin(flag / 6 * Math.PI) * 0.41, 34.6, 0.55, 0.45, 0.08,
        [0xdd7b7b, 0x71aab3, 0xf1c866, 0x82bb79][flag % 4]);
      panel.rotation.z = (flag - 3) * 0.075;
    }
    this.group.add(this.festival);
    const walkers = [
      { kind: 'cat', color: 0xd7a67d, x: -55, z: 28, radius: 2.4 },
      { kind: 'dog', color: 0x8a5e3d, x: -43, z: 38, radius: 2.8 },
      { kind: 'rabbit', color: 0xf2e5d6, x: 37, z: 77, radius: 3.5 },
      { kind: 'duck', color: 0xf2d683, x: 44, z: 83, radius: 2.9 },
      { kind: 'rabbit', color: 0x9e8e79, x: 50, z: 76, radius: 2.1 }
    ] as const;
    walkers.forEach(entry => {
      const body = animal(entry.kind, entry.color);
      this.group.add(body); this.creatures.push({ ...entry, group: body });
    });
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      block(bird, -0.18, 0, 0, 0.35, 0.06, 0.23, 0xece2d3);
      block(bird, 0.18, 0, 0, 0.35, 0.06, 0.23, 0xece2d3);
      this.group.add(bird); this.birds.push(bird);
    }
    for (const [id, group] of this.treasures) {
      const p = TREASURES[id];
      const gem = block(group, 0, 0, 0, 0.48, 0.48, 0.48, 0xffcb69);
      gem.rotation.z = Math.PI / 4;
      group.position.set(p.x, 0.6, p.z); this.group.add(group);
    }
    for (const p of GARDEN_PLOTS) {
      const flower = new THREE.Group(); flower.position.set(p.x, 0, p.z);
      block(flower, 0, 0.35, 0, 0.11, 0.7, 0.11, 0x3e8352);
      block(flower, 0, 0.74, 0, 0.55, 0.27, 0.5, 0xe3849c);
      const tree = new THREE.Group(); tree.position.copy(flower.position);
      block(tree, 0, 0.72, 0, 0.25, 1.44, 0.25, 0x79563a);
      block(tree, 0, 1.55, 0, 1.25, 1.12, 1.25, 0x62a75f);
      this.group.add(flower, tree); this.plants.push({ flower, tree });
    }
    CLEANUP_SPOTS.forEach((p, i) => {
      const trash = block(this.group, p.x, 0.13, p.z, 0.36, 0.24, 0.38, [0xe7d7bb, 0x73add0, 0xd89e64][i]);
      trash.rotation.y = i + 0.75; this.litter.push(trash);
    });
    block(this.kite, 0, 0, 0, 1.45, 1.45, 0.09, 0xe3898e).rotation.z = Math.PI / 4;
    block(this.kite, 0, -1.28, 0, 0.04, 1.6, 0.045, 0xe4d7a8);
    this.kite.visible = false; this.group.add(this.kite);
    this.cyclist.group.position.y = 0.9;
    this.cycle.add(this.cycleBike.group, this.cyclist.group); this.group.add(this.cycle);
    this.homePet.add(this.pets.cat, this.pets.dog);
    this.homePet.position.set(124.5, 0, 2.2);
  }

  sync(save: AdventureSave, day: number, picked: (index: number) => boolean): void {
    this.festival.visible = [0, 6, 7, 10, 11].includes(day % 14);
    for (const [id, gem] of this.treasures) gem.visible = !save.treasures.includes(id);
    this.plants.forEach(({ flower, tree }, i) => {
      const plot = save.garden[i];
      flower.visible = plot?.plant === 'flower'; tree.visible = plot?.plant === 'tree';
      if (plot) (plot.plant === 'flower' ? flower : tree).scale.setScalar(Math.min(1, 0.35 + (day - plot.day) * 0.36 + Number(plot.watered === day) * 0.15));
    });
    this.litter.forEach((mesh, i) => { mesh.visible = !picked(i); });
    this.pets.cat.visible = save.pet === 'cat'; this.pets.dog.visible = save.pet === 'dog';
  }

  setKite(visible: boolean, t: number, x: number, z: number): void {
    this.kite.visible = visible;
    if (!visible) return;
    this.kite.position.set(x + 2.3 + Math.sin(t * 1.45), 4.7 + Math.cos(t * 2) * 0.38, z - 2.2);
    this.kite.rotation.z = Math.sin(t * 2) * 0.24;
  }

  cabinPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.cabins[0].getWorldPosition(target);
  }

  update(dt: number, t: number, indoors: boolean): void {
    if (indoors) {
      this.homePet.rotation.y = Math.sin(t / 3) * 0.7;
      for (const pet of Object.values(this.pets)) pet.position.z = Math.sin(t * 0.6) * 0.6;
      return;
    }
    this.wheel.rotation.z = t * 0.19;
    this.cabins.forEach(cabin => { cabin.rotation.z = -this.wheel.rotation.z; });
    this.creatures.forEach((entry, i) => {
      const angle = t * (0.33 + i * 0.04) + i * 2;
      entry.group.position.set(entry.x + Math.sin(angle) * entry.radius, 0.035 + Math.abs(Math.sin(t * 5 + i)) * 0.045, entry.z + Math.cos(angle) * entry.radius);
      entry.group.rotation.y = angle + Math.PI / 2;
    });
    this.birds.forEach((bird, i) => {
      bird.position.set(Math.sin(t * 0.25 + i * 0.4) * 27 - 40, 12 + Math.sin(t * 1.3 + i) * 0.6 + i, Math.cos(t * 0.25 + i * 0.4) * 27 + 30);
      bird.rotation.y = t * 0.25 + i * 0.4 + Math.PI / 2;
      bird.rotation.z = Math.sin(t * 8 + i) * 0.55;
    });
    for (const gem of this.treasures.values()) { gem.rotation.y = t * 1.5; gem.position.y = 0.63 + Math.sin(t * 3) * 0.12; }
    const travel = (t * 3.9) % 140;
    this.cycle.position.set(travel < 70 ? 12 + travel : 152 - travel, 0.09, -9.5);
    this.cycle.rotation.y = travel < 70 ? Math.PI / 2 : -Math.PI / 2;
    this.cycleBike.spin(dt * 3.9);
    this.cyclist.update(dt, { speed: 3.9, running: false, grounded: true, vy: 0, riding: true });
  }
}

export class Precipitation {
  readonly group = new THREE.Group();
  private readonly drops = 180;
  private readonly rainCoords = new Float32Array(this.drops * 6);
  private readonly snowCoords = new Float32Array(this.drops * 3);
  private readonly drift = new Float32Array(this.drops * 4);
  private readonly rain = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xb1cce5, transparent: true, opacity: 0.63, depthWrite: false }));
  private readonly snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xf6f9ff, size: 0.21, transparent: true, opacity: 0.91, depthWrite: false }));

  constructor() {
    const r = seededRandom(842);
    for (let i = 0; i < this.drift.length; i++) this.drift[i] = r();
    this.rain.geometry.setAttribute('position', new THREE.BufferAttribute(this.rainCoords, 3).setUsage(THREE.DynamicDrawUsage));
    this.snow.geometry.setAttribute('position', new THREE.BufferAttribute(this.snowCoords, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain.frustumCulled = this.snow.frustumCulled = false;
    this.group.add(this.rain, this.snow);
  }

  update(weather: Weather, outside: boolean, low: boolean, t: number, x: number, z: number): void {
    this.group.visible = outside && weather !== 'clear';
    if (!this.group.visible) return;
    this.group.position.set(x, 0, z);
    const raining = weather === 'rain';
    this.rain.visible = raining; this.snow.visible = !raining;
    const count = low ? 65 : this.drops;
    const coords = raining ? this.rainCoords : this.snowCoords;
    const model = raining ? this.rain : this.snow;
    model.geometry.setDrawRange(0, count * (raining ? 2 : 1));
    for (let i = 0; i < count; i++) {
      const n = i * 4, offset = i * (raining ? 6 : 3);
      coords[offset] = this.drift[n] * 34 - 17 + Math.sin(t + i) * (raining ? 0.18 : 0.8);
      coords[offset + 1] = 17 - (this.drift[n + 1] * 17 + t * (raining ? 15 : 2.5) * (0.8 + this.drift[n + 3] * 0.4)) % 17;
      coords[offset + 2] = this.drift[n + 2] * 34 - 17;
      if (raining) {
        coords[offset + 3] = coords[offset] - 0.075;
        coords[offset + 4] = coords[offset + 1] + 0.56;
        coords[offset + 5] = coords[offset + 2] + 0.06;
      }
    }
    model.geometry.attributes.position.needsUpdate = true;
  }
}
