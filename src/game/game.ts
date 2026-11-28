import * as THREE from 'three';
import { CollisionWorld, distToBox } from '../core/collision';
import type { Box } from '../core/collision';
import { Input } from '../core/input';
import { Atmosphere } from '../render/atmosphere';
import { buildRoom } from '../render/interiors';
import { buildTown } from '../render/town';
import type { TownScene } from '../render/town';
import { Character } from '../entities/character';
import { Bike } from '../entities/bike';
import { Traffic } from '../entities/traffic';
import { buildRoomCollision, buildTownCollision } from '../world/colliders';
import {
  ActionId, BUILDINGS, InteriorId, LocationId, PRODUCTS, ROOMS, SPAWN_TOWN, TOWN_BOUND, roomEntry
} from '../world/layout';
import { Hud } from './hud';

interface Interaction {
  name: string;
  x: number; z: number; reach: number;
  box?: Box;
  run: () => void;
}

interface Location {
  id: LocationId;
  group: THREE.Group;
  world: CollisionWorld;
  interactions: Interaction[];
  bounds: [number, number, number, number]; // minX,maxX,minZ,maxZ
  indoors: boolean;
}

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const LOC_NAMES: Record<LocationId, string> = {
  town: 'Şehir', market: 'Market', home: 'Aile evi', school: 'Okul', sports: 'Spor salonu'
};
const QUESTS = [
  ['İlk okul günü', 'Evden çık ve okula git. Kapının önünde E tuşuna bas.'],
  ['Alışveriş zamanı', 'Markete git, raflardan ürün seç ve kasada ödeme yap.'],
  ['Eve dön', 'Eve gidip yatağında dinlen veya ders çalış.'],
  ['Serbest gün', 'Şehri keşfet: bisiklete bin, spor yap, ders çalış.']
];

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private atmosphere: Atmosphere;
  private input: Input;
  private hud = new Hud();
  private town: TownScene;
  private traffic = new Traffic();
  private character = new Character();
  private bike = new Bike();
  private locations = {} as Record<LocationId, Location>;
  private loc: Location;

  // Oyuncu
  private px = 0; private py = 0; private pz = 0;
  private vx = 0; private vz = 0; private vy = 0;
  private grounded = true; private coyote = 0; private jumpBuf = 0;
  private facing = 0;
  private riding = false;
  private crashCd = 0;

  // Kamera
  private yaw = 0; private pitch = -0.28;
  private firstPerson = false;
  private camTarget = new THREE.Vector3();
  private camDist = 6.5;

  // Durum
  private money = 150; private energy = 100; private hunger = 85; private happiness = 70; private study = 0;
  private minute = 420; private day = 0; private quest = 0;
  private cart = new Map<string, number>();

  private transitionUntil = 0;
  private last = performance.now();
  private currentInteraction: Interaction | null = null;
  private bikeSpot = { x: -12, z: 11 };

  constructor(private canvas: HTMLCanvasElement) {
    const coarse = matchMedia('(pointer:coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 520);
    this.atmosphere = new Atmosphere(this.scene, coarse ? 1024 : 2048);
    this.input = new Input(canvas);

    // Şehir
    this.town = buildTown();
    this.scene.add(this.town.group, this.traffic.group, this.bike.group, this.character.group);
    this.locations.town = {
      id: 'town', group: this.town.group, world: buildTownCollision(), interactions: [],
      bounds: [-TOWN_BOUND, TOWN_BOUND, -TOWN_BOUND, TOWN_BOUND], indoors: false
    };
    // İç mekanlar
    for (const id of Object.keys(ROOMS) as InteriorId[]) {
      const r = ROOMS[id];
      const group = buildRoom(r);
      group.visible = false;
      this.scene.add(group);
      this.locations[id] = {
        id, group, world: buildRoomCollision(r), indoors: true,
        bounds: [r.cx - r.w / 2 + 0.4, r.cx + r.w / 2 - 0.4, r.cz - r.d / 2 + 0.4, r.cz + r.d / 2 + 1.2],
        interactions: r.interactions.map(it => ({
          name: it.name,
          x: r.cx + it.x, z: r.cz + it.z, reach: it.reach,
          box: it.rect ? { minX: r.cx + it.rect.x - it.rect.w / 2, maxX: r.cx + it.rect.x + it.rect.w / 2,
            minZ: r.cz + it.rect.z - it.rect.d / 2, maxZ: r.cz + it.rect.z + it.rect.d / 2, bottom: 0, top: 1 } : undefined,
          run: () => this.runAction(it.action, it.product)
        }))
      };
    }
    // Şehir etkileşimleri: bina kapıları + bisiklet
    for (const b of BUILDINGS) {
      this.locations.town.interactions.push({
        name: b.doorName, x: b.doorX, z: b.doorZ, reach: 2.6, run: () => this.enter(b.id)
      });
    }
    this.locations.town.interactions.push({
      name: 'Bisiklet', x: this.bikeSpot.x, z: this.bikeSpot.z, reach: 2.4, run: () => this.mountBike()
    });
    this.bike.group.position.set(this.bikeSpot.x, 0, this.bikeSpot.z);
    this.bike.group.rotation.y = Math.PI / 2;

    this.loc = this.locations.town;
    this.px = SPAWN_TOWN.x; this.pz = SPAWN_TOWN.z; this.yaw = SPAWN_TOWN.yaw; this.facing = 0;
    this.snapCamera();
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.hud.toast('Okul hayatına hoş geldin! Evden çıkıp okula git.');
    this.refreshHud(true);
    requestAnimationFrame(t => this.frame(t));
  }

  /* ------------------------------ Döngü ------------------------------ */

  private resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.9 ? 75 : 65;
    this.camera.updateProjectionMatrix();
  }

  private frame(now: number): void {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.update(dt, now);
    this.renderer.render(this.scene, this.camera);
  }

  private update(dt: number, now: number): void {
    const busy = now < this.transitionUntil;
    // Bakış
    const look = this.input.consumeLook();
    this.yaw -= look.x * 0.0026;
    this.pitch = Math.max(-1.15, Math.min(0.5, this.pitch - look.y * 0.002));
    if (this.input.camQueued) {
      this.input.camQueued = false;
      this.firstPerson = !this.firstPerson;
      this.hud.toast(this.firstPerson ? 'Birinci şahıs kamera' : 'Üçüncü şahıs kamera');
    }
    if (this.input.jumpQueued) { this.input.jumpQueued = false; this.jumpBuf = 0.12; }
    if (this.input.interactQueued) { this.input.interactQueued = false; if (!busy) this.interact(); }

    if (!busy) this.movePlayer(dt);

    // Trafik (yalnızca şehirde)
    this.crashCd = Math.max(0, this.crashCd - dt);
    if (this.loc.id === 'town') { this.traffic.update(dt); this.carCollisions(); }
    this.town.update(dt);

    // Zaman ve ihtiyaçlar
    this.minute += dt * 1.5;
    if (this.minute >= 1440) { this.minute -= 1440; this.day++; }
    this.hunger = Math.max(0, this.hunger - dt * 0.035);

    this.updateInteraction();
    this.updateCamera(dt);
    this.atmosphere.update(this.minute, new THREE.Vector3(this.px, this.py, this.pz), this.loc.indoors);
    this.refreshHud(false);
  }

  /* ------------------------------ Oyuncu ------------------------------ */

  private movePlayer(dt: number): void {
    const m = this.input.getMove();
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);   // kameranın baktığı yön
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);   // kameranın sağı
    const wantRun = this.input.running && this.energy > 0;
    const speed = this.riding ? 12 : wantRun ? 9 : 5.2;
    const dx = (fx * m.z + rx * m.x), dz = (fz * m.z + rz * m.x);
    const k = Math.min(1, (this.grounded ? 14 : 4) * dt);
    this.vx += (dx * speed - this.vx) * k;
    this.vz += (dz * speed - this.vz) * k;
    const radius = this.riding ? 0.65 : 0.4;
    const w = this.loc.world;

    const r = w.move(this.px, this.pz, this.py, this.vx * dt, this.vz * dt, radius);
    if (r.hit) {
      // Duvara çarpan bileşeni sönümle (kayma korunur)
      const rvx = (r.x - this.px) / Math.max(dt, 1e-6), rvz = (r.z - this.pz) / Math.max(dt, 1e-6);
      this.vx = rvx; this.vz = rvz;
    }
    this.px = r.x; this.pz = r.z;
    const [minX, maxX, minZ, maxZ] = this.loc.bounds;
    this.px = Math.max(minX, Math.min(maxX, this.px));
    this.pz = Math.max(minZ, Math.min(maxZ, this.pz));

    // Dikey: zıplama (tampon + coyote) ve yerçekimi
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.coyote = this.grounded ? 0.1 : Math.max(0, this.coyote - dt);
    if (this.jumpBuf > 0 && this.coyote > 0 && !this.riding) {
      this.vy = 7.2; this.grounded = false; this.coyote = 0; this.jumpBuf = 0;
    }
    const floor = w.groundAt(this.px, this.pz, this.py, radius);
    this.vy -= 18 * dt;
    this.py += this.vy * dt;
    if (this.py <= floor && this.vy <= 0) { this.py = floor; this.vy = 0; this.grounded = true; }
    else this.grounded = false;
    if (this.py < 0) { this.py = 0; this.vy = 0; this.grounded = true; }

    const hs = Math.hypot(this.vx, this.vz);
    if (hs > 0.3) {
      const target = Math.atan2(this.vx, this.vz);
      let diff = target - this.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.facing += diff * Math.min(1, (this.riding ? 7 : 15) * dt);
    }
    if (wantRun && hs > 1 && !this.riding) this.energy = Math.max(0, this.energy - dt * 1.5);

    // Görsel
    const g = this.character.group;
    g.position.set(this.px, this.py + (this.riding ? 0.35 : 0), this.pz);
    g.rotation.y = this.facing;
    this.character.update(dt, { speed: hs, running: wantRun, grounded: this.grounded, vy: this.vy, riding: this.riding });
    if (this.riding) {
      this.bike.group.position.set(this.px, this.py, this.pz);
      this.bike.group.rotation.y = this.facing;
      this.bike.spin(hs * dt);
    }

    // Binanın kapı boşluğundan çıkış: çıkış çizgisini geçince şehre dön
    if (this.loc.indoors) {
      const r2 = ROOMS[this.loc.id as InteriorId];
      if (this.pz > r2.cz + r2.d / 2 - 0.1 && Math.abs(this.px - r2.cx) < 1.1) this.leave();
    }
  }

  private carCollisions(): void {
    const radius = this.riding ? 0.65 : 0.4;
    for (const c of this.traffic.cars) {
      const b = c.box;
      if (this.py >= b.top) continue;
      if (distToBox(this.px, this.pz, b) >= radius) continue;
      // Araç katı bir cisim: oyuncuyu en kısa eksende dışarı it
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      const pushX = (b.maxX - b.minX) / 2 + radius - Math.abs(this.px - cx);
      const pushZ = (b.maxZ - b.minZ) / 2 + radius - Math.abs(this.pz - cz);
      let ox = 0, oz = 0;
      if (pushX < pushZ) ox = Math.sign(this.px - cx || 1) * pushX; else oz = Math.sign(this.pz - cz || 1) * pushZ;
      const r = this.loc.world.move(this.px, this.pz, this.py, ox, oz, radius);
      this.px = r.x; this.pz = r.z;
      if (this.crashCd <= 0) {
        const n = Math.hypot(ox, oz) || 1;
        this.vx = (ox / n) * 7; this.vz = (oz / n) * 7; this.vy = 4; this.grounded = false;
        this.energy = Math.max(0, this.energy - 5);
        if (this.riding) this.dismount(true);
        this.crashCd = 2.2;
        this.hud.toast('Araba çarptı! Dikkatli ol, enerjin düştü.');
      }
    }
  }

  /* ------------------------------ Kamera ------------------------------ */

  private snapCamera(): void {
    this.camTarget.set(this.px, this.py + 1.9, this.pz);
    this.camDist = this.loc.indoors ? 4.4 : 6.5;
  }

  private updateCamera(dt: number): void {
    const cosP = Math.cos(this.pitch), sinP = Math.sin(this.pitch);
    const lx = -Math.sin(this.yaw) * cosP, lz = -Math.cos(this.yaw) * cosP;   // bakış yönü
    const target = new THREE.Vector3(this.px, this.py + (this.riding ? 2.3 : 1.9), this.pz);
    this.camTarget.lerp(target, 1 - Math.exp(-22 * dt));
    this.character.setBodyVisible(!this.firstPerson);
    if (this.firstPerson) {
      this.camera.position.set(this.px + lx * 0.2, this.py + (this.riding ? 2.2 : 2.05), this.pz + lz * 0.2);
      this.camera.lookAt(this.camera.position.x + lx * 10, this.camera.position.y + sinP * 10, this.camera.position.z + lz * 10);
      return;
    }
    const desired = this.loc.indoors ? 4.4 : 6.5;
    // Kamerayı duvar/tavan/bina içine sokma: ışın at, çarpmadan 0.3 önce dur.
    const hit = this.loc.world.raycast(target.x, target.y, target.z, -lx, -sinP, -lz, desired + 0.4);
    const allowed = Math.max(0.05, Math.min(desired, hit - 0.3));
    this.camDist = allowed < this.camDist ? allowed : this.camDist + (allowed - this.camDist) * (1 - Math.exp(-4 * dt));
    this.camDist = Math.min(this.camDist, allowed);
    // Kamera karaktere çok yaklaştıysa (duvara yaslanmış) gövdeyi gizle; içinden bakmasın.
    this.character.setBodyVisible(this.camDist > 1.3);
    const t = this.camTarget;
    let cy = t.y - sinP * this.camDist;
    cy = Math.max(0.4, this.loc.indoors ? Math.min(cy, 3.6) : cy);
    this.camera.position.set(t.x - lx * this.camDist, cy, t.z - lz * this.camDist);
    this.camera.lookAt(t.x, t.y - 0.25, t.z);
  }

  /* ------------------------------ Etkileşim ------------------------------ */

  private updateInteraction(): void {
    let best: Interaction | null = null, bd = Infinity;
    for (const it of this.loc.interactions) {
      const d = it.box ? distToBox(this.px, this.pz, it.box) : Math.hypot(this.px - it.x, this.pz - it.z);
      if (d <= it.reach && d < bd) { best = it; bd = d; }
    }
    if (this.riding) best = best && best.name === 'Bisiklet' ? null : best;
    this.currentInteraction = best;
    this.hud.setPrompt(this.riding && this.loc.id === 'town' ? 'Bisikletten in' : best ? best.name : null);
  }

  private interact(): void {
    if (this.riding) { this.dismount(false); return; }
    if (this.currentInteraction) this.currentInteraction.run();
    else this.hud.toast('Yakında etkileşime geçebileceğin bir nesne yok.');
  }

  private runAction(a: ActionId, product?: string): void {
    switch (a) {
      case 'exit': this.leave(); break;
      case 'buy': this.buy(product!); break;
      case 'checkout': this.checkout(); break;
      case 'sleep': this.sleep(); break;
      case 'study':
        if (this.energy < 12) { this.hud.toast('Çok yorgunsun. Önce yatağında uyu.'); break; }
        this.energy -= 12; this.study++; this.hud.toast('Masaya oturup ders çalıştın. Öğrenme puanı +1.'); break;
      case 'play':
        if (this.energy < 8) { this.hud.toast('Oyun oynayacak enerjin kalmadı. Biraz uyu.'); break; }
        this.energy -= 8; this.happiness = Math.min(100, this.happiness + 18); this.hud.toast('Konsolun başında oyun oynadın. Mutluluk arttı!'); break;
      case 'board': this.study++; this.hud.toast('Ders panosunu inceledin. Öğrenme puanı +1.'); break;
      case 'sport':
        if (this.energy < 8) { this.hud.toast('Spor için enerjin yok. Biraz dinlen.'); break; }
        this.energy -= 8; this.happiness = Math.min(100, this.happiness + 12); this.hud.toast('Spor yaptın. Mutluluk arttı.'); break;
    }
  }

  private buy(name: string): void {
    const p = PRODUCTS.find(x => x.name === name)!;
    if (this.cart.has(name)) { this.hud.toast(name + ' zaten sepette. Kasaya götür!'); return; }
    if (this.money < p.price) { this.hud.toast('Bu ürünü almak için paran yetmiyor.'); return; }
    this.cart.set(name, p.price);
    this.hud.toast(name + ' sepete eklendi (₺' + p.price + '). Kasaya götürüp öde.');
  }

  private checkout(): void {
    if (!this.cart.size) { this.hud.toast('Sepetin boş. Önce raflardan ürün seç.'); return; }
    let total = 0, food = false;
    for (const [n, pr] of this.cart) { total += pr; if (PRODUCTS.find(p => p.name === n)?.food) food = true; }
    if (this.money < total) { this.hud.toast('Sepet tutarı ₺' + total + '. Paran yeterli değil.'); return; }
    this.money -= total;
    if (food) this.hunger = Math.min(100, this.hunger + 22);
    this.hud.toast('Alışveriş tamamlandı! ' + this.cart.size + ' ürün için ₺' + total + ' ödedin.');
    this.cart.clear();
    if (this.quest === 1) this.setQuest(2);
  }

  private sleep(): void {
    if (this.minute >= 420) this.day++;
    this.minute = 420; this.energy = 100; this.hunger = Math.max(0, this.hunger - 8);
    this.hud.toast('Yatağa uzandın, uyudun ve sabah uyandın. Enerji doldu.');
    if (this.quest === 2) this.setQuest(3);
  }

  private setQuest(i: number): void { this.quest = i; this.hud.setQuest(QUESTS[i][0], QUESTS[i][1]); }

  private mountBike(): void {
    if (this.loc.id !== 'town') return;
    this.riding = true;
    this.hud.toast('Bisiklete bindin! WASD ile sür, E ile in.');
  }

  private dismount(crash: boolean): void {
    this.riding = false;
    if (!crash) this.hud.toast('Bisikletten indin.');
    // Bisiklet bulunduğu yerde kalır
    this.bike.group.position.y = 0;
    this.bikeSpotUpdate();
  }

  private bikeSpotUpdate(): void {
    const it = this.locations.town.interactions.find(i => i.name === 'Bisiklet');
    if (it) { it.x = this.bike.group.position.x; it.z = this.bike.group.position.z; }
  }

  /* ------------------------------ Mekan geçişleri ------------------------------ */

  private enter(id: InteriorId): void {
    if (this.riding) { this.hud.toast('Önce bisikletten in.'); return; }
    this.transition(() => {
      const r = ROOMS[id], e = roomEntry(r);
      this.switchTo(this.locations[id]);
      this.px = e.x; this.pz = e.z; this.py = 0; this.vx = this.vz = this.vy = 0;
      this.yaw = 0; this.facing = Math.PI;
      this.atmosphere.setRoom(r.cx, r.cz, r.w, r.d, true);
      this.snapCamera();
      this.hud.toast(r.welcome);
      if (id === 'school' && this.quest === 0) this.setQuest(1);
    });
  }

  private leave(): void {
    if (!this.loc.indoors || performance.now() < this.transitionUntil) return;
    const id = this.loc.id as InteriorId;
    const b = BUILDINGS.find(x => x.id === id)!;
    this.transition(() => {
      this.switchTo(this.locations.town);
      this.px = b.exitX; this.pz = b.exitZ; this.py = 0; this.vx = this.vz = this.vy = 0;
      this.yaw = b.door === 1 ? Math.PI : 0; this.facing = b.door === 1 ? 0 : Math.PI;
      this.atmosphere.setRoom(0, 0, 0, 0, false);
      this.snapCamera();
      this.hud.toast('Kapıdan dışarı çıktın.');
    });
  }

  private switchTo(l: Location): void {
    if (l !== this.loc) this.loc.group.visible = false;
    l.group.visible = true;
    const town = this.locations.town;
    this.traffic.group.visible = l === town;
    this.bike.group.visible = l === town;
    this.loc = l;
    this.hud.setLocation(LOC_NAMES[l.id]);
  }

  /** Karartma ile geçiş: ekran kararırken ışınlanır, sonra açılır. */
  private transition(action: () => void): void {
    this.transitionUntil = performance.now() + 420;
    this.hud.fade(true);
    setTimeout(() => { action(); this.hud.fade(false); }, 220);
  }

  /* ------------------------------ HUD ------------------------------ */

  private refreshHud(force: boolean): void {
    const h = Math.floor(this.minute / 60), m = Math.floor(this.minute % 60);
    this.hud.setClock(`${DAYS[this.day % 7]} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    this.hud.setStats(this.money, this.energy, this.hunger, this.happiness, this.study);
    let total = 0; this.cart.forEach(v => (total += v));
    this.hud.setCart(this.cart.size, total);
    if (force) { this.hud.setQuest(QUESTS[this.quest][0], QUESTS[this.quest][1]); this.hud.setLocation(LOC_NAMES[this.loc.id]); }
  }
}
