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
  ActionId, BENCHES, BUILDINGS, InteriorId, LocationId, PRODUCTS, ROOMS, SPAWN_TOWN, TOWN_BOUND, roomEntry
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
  private character: Character;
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
  private npcs: { name: string; role: string; x: number; z: number; group: THREE.Group; dialogue: string[] }[] = [];
  private dayQuestIndex = -1;
  private lastQuestDay = -1;
  private claimedNpcTasks = new Set<string>();
  private basketball: THREE.Mesh | null = null;
  private ballHeld = false;
  private ballVelocity = new THREE.Vector3();
  private sittingUntil = 0;
  private raceActive = false;
  private raceProgress = 0;
  private raceOpponentProgress = 0;
  private raceOpponent: THREE.Group | null = null;
  private mapOpen = false;
  private playerName = 'Öğrenci';

  constructor(private canvas: HTMLCanvasElement, config: { name?: string; gender?: string; shirt?: number; pants?: number; hair?: number; accessory?: string } = {}) {
    const coarse = matchMedia('(pointer:coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 520);
    this.atmosphere = new Atmosphere(this.scene, coarse ? 1024 : 2048);
    this.input = new Input(canvas);
    this.playerName = config.name || 'Öğrenci';
    this.character = new Character(config.shirt ?? 0x3979b9, config.pants ?? 0x28364a, 0xe5b88f, config.hair ?? 0x49352c, config.accessory || 'none', config.gender || 'boy');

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
    this.locations.town.interactions.push({ name: 'Bisiklet yarışı', x: -32, z: -28, reach: 3.2, run: () => this.startRace() });
    for (const b of BENCHES) this.locations.town.interactions.push({ name: 'Bankta otur', x: b.x, z: b.z, reach: 1.8, run: () => this.sitBench() });
    this.locations.town.interactions.push({
      name: 'Bisiklet', x: this.bikeSpot.x, z: this.bikeSpot.z, reach: 2.4, run: () => this.mountBike()
    });
    this.bike.group.position.set(this.bikeSpot.x, 0, this.bikeSpot.z);
    this.bike.group.rotation.y = Math.PI / 2;
    this.createNpcs();
    this.createRaceOpponent();
    this.createBasketball();
    this.createTownSignals();
    this.installMap();
    this.installControls();
    this.refreshDailyQuest();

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


  private makeNpc(name: string, role: string, x: number, z: number, shirt: number, dialogue: string[], location: LocationId = 'town'): void {
    const g = new THREE.Group();
    const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const part = (w:number,h:number,d:number,c:number,y:number) => { const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c)); m.position.y=y; m.castShadow=true; g.add(m); };
    part(.72,.9,.42,shirt,1.25); part(.62,.62,.62,0xe5b88f,2.02); part(.66,.22,.66,0x49352c,2.43);
    part(.22,.72,.24,0x28364a,.48);
    const pos = location === 'town' ? new THREE.Vector3(x,0,z) : new THREE.Vector3(ROOMS[location as InteriorId].cx+x,0,ROOMS[location as InteriorId].cz+z);
    g.position.copy(pos); this.scene.add(g);
    this.npcs.push({name,role,x:pos.x,z:pos.z,group:g,dialogue});
    const target = location === 'town' ? this.locations.town : this.locations[location];
    target.interactions.push({name:`${name} ile konuş`,x:pos.x,z:pos.z,reach:2.7,run:()=>this.talkNpc(name)});
  }

  private createNpcs(): void {
    this.makeNpc('Anne','Anne',-5,1,0xc85f83,['Hoş geldin! Bugün marketten ekmek alır mısın?','Harika iş çıkardın. Ailemiz sana güveniyor.','Dinlenmeyi de unutma, enerji çok önemli.'],'home');
    this.makeNpc('Baba','Baba',5,1,0x3979b9,['Bisikletini temiz tut. Bugün küçük bir görevim var.','Şehirdeki tabelaları kontrol et, dikkatli ol.','Yarışta kendine güven ama güvenliği unutma.'],'home');
    this.makeNpc('Öğretmen','Öğretmen',0,-6,0x4a8a65,['Derse hoş geldin! Tahtayı inceleyip bir öğrenme puanı kazanabilirsin.','Soru sormaktan çekinme. Öğrenmenin yolu meraktan geçer.'], 'school');
    this.makeNpc('Zeynep','Öğrenci',-5,1,0xd96a88,['Merhaba! Bahçede oyun oynayalım mı?','Basketbol oynamayı seviyorum!'], 'school');
    this.makeNpc('Mert','Öğrenci',5,1,0x477e9d,['Bisiklet yarışına katıldın mı? Çok eğlenceli!','Bugün spor salonunda görüşürüz.'], 'school');
    this.makeNpc('Antrenör','Antrenör',-5,3,0x3d8c73,['Basketbol topunu al, potaya yaklaş ve E ile atış yap.','Güzel atış! Biraz daha yukarı nişan al.'], 'sports');
    this.makeNpc('Can','Yarışçı',-36,-28,0xc47b3b,['Yarışa hazır mısın? Bisikletine bin ve benimle kapış!']);
    this.makeNpc('Komşu','Şehir sakini',30,16,0x6d8eaa,['Merhaba! Şehrimizdeki yaya geçitlerini kullanmayı unutma.']);
    this.makeNpc('Bisikletçi','Şehir sakini',-34,34,0x4e9872,['Bisiklet yarışına katılmak için yarış alanına git.']);
    this.makeNpc('Esnaf','Şehir sakini',17,-20,0xb47a42,['Market alışverişinden sonra enerjini kontrol etmeyi unutma.']);
    this.npcs.forEach(n => { if (n.role !== 'Anne' && n.role !== 'Baba' && n.role !== 'Öğretmen' && n.role !== 'Öğrenci' && n.role !== 'Antrenör' && n.role !== 'Yarışçı') return; });
  }

  private talkNpc(name: string): void {
    const npc=this.npcs.find(n=>n.name===name); if(!npc) return;
    const line=npc.dialogue[this.day % npc.dialogue.length];
    this.hud.toast(`${name}: “${line}”`);
    if (name==='Anne' || name==='Baba') {
      const key=`${this.day}:${name}`; if(this.claimedNpcTasks.has(key)){this.hud.toast(`${name}: Bugünkü görevimizi zaten tamamladın. Yarın yeni bir görevim olacak!`);return;}
      this.claimedNpcTasks.add(key); const reward=15+this.day*5; this.money+=reward; this.hud.toast(`${name}: ${line} Görev tamamlandı! +₺${reward}`);
    } else if (name==='Öğretmen') { this.study++; }
  }

  private createRaceOpponent(): void {
    const g=new THREE.Group(); const frame=new THREE.MeshStandardMaterial({color:0xd34f43}); const rubber=new THREE.MeshStandardMaterial({color:0x20252b});
    for(const z of [-.8,.8]){const w=new THREE.Mesh(new THREE.TorusGeometry(.38,.07,8,18),rubber);w.position.set(0,.42,z);g.add(w);}
    const bar=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,1.45),frame);bar.position.y=.75;g.add(bar);
    const rider=new THREE.Mesh(new THREE.BoxGeometry(.5,.85,.38),new THREE.MeshStandardMaterial({color:0xc47b3b}));rider.position.set(0,1.35,0);g.add(rider);
    g.position.set(-36,0,-30);this.scene.add(g);this.raceOpponent=g;
  }
  private createBasketball(): void {
    const mat=new THREE.MeshStandardMaterial({color:0xe87527,roughness:.8});
    this.basketball=new THREE.Mesh(new THREE.SphereGeometry(.38,18,14),mat);
    this.basketball.position.set(183,0.38,3); this.basketball.castShadow=true; this.scene.add(this.basketball);
    this.locations.sports.interactions.push({name:'Basketbol topunu al / at',x:183,z:3,reach:2.2,run:()=>{ if(!this.ballHeld){this.ballHeld=true;this.basketball!.position.set(this.px, this.py+1.1,this.pz);this.hud.toast('Topu aldın. Potaya dönüp E tuşuyla atış yap!');}else this.shootBasketball(); }});
  }
  private shootBasketball(): void {
    if(!this.basketball) return; this.ballHeld=false;
    const dir=new THREE.Vector3(-Math.sin(this.yaw),.62,-Math.cos(this.yaw)).normalize();
    this.basketball.position.set(this.px, this.py+1.5,this.pz); this.ballVelocity.copy(dir.multiplyScalar(11));
    this.hud.toast('Şut! Potayı hedefle.');
  }
  private sitBench(): void { if(performance.now()<this.sittingUntil)return; this.sittingUntil=performance.now()+6000; this.energy=Math.min(100,this.energy+8); this.happiness=Math.min(100,this.happiness+3); this.character.group.position.y=this.py-.55; this.hud.toast('Bankta oturdun. 6 saniye boyunca enerjin yavaşça dolacak.'); }
  private startRace(): void { if(!this.riding){this.hud.toast('Yarış için önce bisikletine bin!');return;} this.raceActive=true;this.raceProgress=0;this.hud.toast('Bisiklet yarışı başladı! Parkuru tamamla, rakipleri geç!'); }
  private refreshDailyQuest(): void { const q=[['Anneye yardım','Annene selam ver ve aile görevini tamamla.'],['Okul hazırlığı','Öğretmeninle konuş ve ders puanı kazan.'],['Spor zamanı','Basketbol potasına isabetli bir atış yap.'],['Bisiklet ustası','Bisiklet yarışını tamamla.'],['Aile görevi','Babanın verdiği görevi tamamla.']]; const i=this.day%q.length; this.dayQuestIndex=i; this.lastQuestDay=this.day; this.quest=i; this.hud.setQuest(q[i][0],q[i][1]); }
  private createTownSignals(): void {
    const group=new THREE.Group(); const poleMat=new THREE.MeshStandardMaterial({color:0x303943});
    for(const [x,z] of [[7.5,7.5],[-7.5,-7.5],[7.5,-7.5],[-7.5,7.5]]){const pole=new THREE.Mesh(new THREE.BoxGeometry(.16,3.5,.16),poleMat);pole.position.set(x,1.75,z);group.add(pole);const box=new THREE.Mesh(new THREE.BoxGeometry(.62,1.55,.42),poleMat);box.position.set(x,3.1,z);group.add(box);[0xff3939,0xffc928,0x39d878].forEach((c,i)=>{const l=new THREE.Mesh(new THREE.SphereGeometry(.16,12,10),new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.45}));l.position.set(x,3.58-i*.48,z+.23);group.add(l);});}
    this.scene.add(group);
  }
  private installMap(): void {
    const panel=document.createElement('div');panel.id='mapPanel';panel.innerHTML='<strong>ŞEHİR HARİTASI</strong><span class="mapClose">M · Kapat</span><div class="mapCanvas"><i class="mapRoad"></i><b class="mapHome">🏠 Ev</b><b class="mapSchool">🏫 Okul</b><b class="mapMarket">🛒 Market</b><b class="mapSport">🏀 Spor</b><b class="mapRace">🚲 Yarış</b><em id="mapPlayer">📍</em></div><small>Konumun harita üzerinde güncellenir.</small>';
    document.body.appendChild(panel); addEventListener('keydown',e=>{if(e.code==='KeyM'){this.mapOpen=!this.mapOpen;panel.classList.toggle('show',this.mapOpen);}});
    this.mapPanel=panel;
  }
  private mapPanel: HTMLDivElement | null = null;
  private installControls(): void { /* Klavye etkileşimleri Input sınıfından yönetilir. */ }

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
    if (this.basketball && !this.ballHeld) {
      this.ballVelocity.y -= 9.8 * dt;
      this.basketball.position.addScaledVector(this.ballVelocity, dt);
      if (this.basketball.position.y < 0.35) { this.basketball.position.y = 0.35; this.ballVelocity.y *= -0.48; this.ballVelocity.x *= 0.72; this.ballVelocity.z *= 0.72; }
      if (this.basketball.position.distanceTo(new THREE.Vector3(190, 2.8, -7.2)) < 0.72 && this.ballVelocity.y < 0) { this.money += 5; this.happiness = Math.min(100, this.happiness + 5); this.ballVelocity.set(0, 0, 0); this.hud.toast('BASKET! +₺5 ödül kazandın!'); }
    }
    if (this.raceActive) { this.raceProgress += dt * (this.riding && Math.hypot(this.vx,this.vz)>2 ? 1.25 : 0); this.raceOpponentProgress += dt * 0.92; if(this.raceOpponent){this.raceOpponent.position.set(-36+Math.min(18,this.raceOpponentProgress),0,-30);} if (this.raceProgress >= 18 || this.raceOpponentProgress >= 18) { this.raceActive = false; if(this.raceProgress>=18){this.money += 40 + this.day * 5; this.hud.toast(`Yarışı kazandın! ₺${40 + this.day * 5} ödül.`);}else this.hud.toast('Rakibin finişe önce ulaştı. Daha hızlı pedal çevir!'); } }

    if (!busy && now >= this.sittingUntil) this.movePlayer(dt);
    if (now < this.sittingUntil) this.energy = Math.min(100, this.energy + dt * 4);
    else if (this.sittingUntil && now >= this.sittingUntil) { this.sittingUntil = 0; this.character.group.position.y = this.py; this.hud.toast('Dinlenmen bitti. Yeniden hareket edebilirsin.'); }

    // Trafik (yalnızca şehirde)
    this.crashCd = Math.max(0, this.crashCd - dt);
    if (this.loc.id === 'town') { this.traffic.update(dt); this.carCollisions(); }
    this.town.update(dt);

    // Zaman ve ihtiyaçlar
    this.minute += dt * 1.5;
    if (this.minute >= 1440) { this.minute -= 1440; this.day++; }
    if (this.day !== this.lastQuestDay) this.refreshDailyQuest();
    this.hunger = Math.max(0, this.hunger - dt * 0.035);

    this.updateInteraction();
    const marker=document.getElementById('mapPlayer'); if(marker){ marker.style.left=(50+this.px/2.2)+'%'; marker.style.top=(50+this.pz/2.2)+'%'; }
    if(this.ballHeld && this.basketball) this.basketball.position.set(this.px+Math.sin(this.yaw)*.55,this.py+1.15,this.pz-Math.cos(this.yaw)*.55);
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
    if (this.ballHeld) { this.shootBasketball(); return; }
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
