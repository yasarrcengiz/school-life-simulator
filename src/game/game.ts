import * as THREE from 'three';
import { CollisionWorld, distToBox } from '../core/collision';
import type { Box } from '../core/collision';
import { Input } from '../core/input';
import { BallSim, BALL_R, shoot as shootBall } from '../core/ball';
import { QuestBoard } from '../core/quests';
import { SEASONS, WEATHER_LABELS, gradeForStudy } from '../core/adventure';
import { ACTIVITIES, activityReward, BOARD_ACTIVITIES, SCHOOL_LESSONS } from '../core/lessons';
import type { ActivityId } from '../core/lessons';
import { buySnack, CANTEEN_MENU, FRIENDS, FRIEND_LEVEL_MAX, RecessGame, STUDENTS, friendLabel, isBreak, schoolPeriod, studentSpot } from '../core/school';
import type { FriendLevels, RecessMode, Routine, StudentId } from '../core/school';
import { BADGES, EXPLORATION_PLACES, Progress, REWARDS } from '../core/progress';
import type { BadgeId } from '../core/progress';
import type { Giver, QuestEvent } from '../core/quests';
import { CHECKPOINTS, PlayerRace, Racer, makeRacers, pathPoint, placeOf, prizeFor, stepRacer } from '../core/race';
import { Atmosphere } from '../render/atmosphere';
import { buildRoom } from '../render/interiors';
import { buildTown } from '../render/town';
import type { TownScene } from '../render/town';
import { DistrictScene, Precipitation } from '../render/districtScene';
import { Appearance, Character, DEFAULT_APPEARANCE } from '../entities/character';
import { Bike } from '../entities/bike';
import { Npc, NPC_RADIUS } from '../entities/npc';
import { Traffic } from '../entities/traffic';
import { buildRoomCollision, buildTownCollision } from '../world/colliders';
import {
  ActionId, BALL_SPAWN, BENCHES, BUILDINGS, CampusRoomId, HOOP, InteriorId, LocationId, NPCS, PRODUCTS, RACE, ROOMS, SPAWN_TOWN, TOWN_BOUND, campusDoor, roomEntry
} from '../world/layout';
import { BUS_STOPS, CLEANUP_SPOTS, DISTRICT_NAMES, GARDEN_PLOTS, TOWN_STATIONS, TREASURE_IDS, TREASURES } from '../world/district';
import { Hud } from './hud';
import { promptIcon, speakerMeta } from './dialogueStyle';
import { DialogueUi } from './dialogueUi';
import { buildDialogue } from './dialogues';
import { MapUi } from './mapUi';
import { loadSettings, openSaveSession, storeSettings } from './persistence';
import type { SaveData, Settings } from './persistence';
import { ProgressUi } from './progressUi';
import { Sounds } from './sounds';
import { LessonUi } from './lessonUi';
import { SchoolUi } from './schoolUi';
import { Adventure } from './adventure';

interface Interaction {
  name: string;
  x: number; z: number; reach: number;
  box?: Box;
  enabled?: () => boolean;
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

interface RacerView { char: Character; bike: Bike; group: THREE.Group }
type RaceState = 'idle' | 'countdown' | 'racing' | 'finished';

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const LOC_NAMES: Record<LocationId, string> = {
  ...DISTRICT_NAMES,
  town: 'Şehir', market: 'Market', home: 'Aile evi', school: 'Okul · Sınıf 5-A', sports: 'Spor salonu', club: 'Kulüp evi', library: 'Kütüphane',
  scienceRoom: 'Fen sınıfı', languageRoom: 'Dil sınıfı', canteen: 'Kantin', recess: 'Teneffüs salonu'
};
const BENCH_TOP = 0.54;
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private atmosphere: Atmosphere;
  private input: Input;
  private saveSession = openSaveSession();
  private hud = new Hud();
  private dialogue = new DialogueUi(() => { this.save(); });
  private progress = new Progress();
  private settings = loadSettings();
  private sounds = new Sounds();
  private progressUi = new ProgressUi({
    equip: appearance => { this.setAppearance(appearance); if (!this.save()) this.hud.toast('Kıyafet kaydedilemedi.'); },
    settings: settings => {
      this.applySettings(settings);
      return storeSettings(settings);
    },
    save: () => this.save() ? 'Oyun bu tarayıcıya kaydedildi.' : 'Oyun kaydedilemedi. Tarayıcı depolamasını kontrol et.',
    sample: () => { void this.sounds.enable().then(() => this.sounds.play('sample')); }
  });
  private lastSave = 0;
  private map = new MapUi();
  private lessons = new LessonUi();
  private schoolUi = new SchoolUi();
  private adventure = new Adventure({
    day: () => this.day, minute: () => this.minute,
    stats: () => ({ money: this.money, study: this.study, stars: this.progress.stars,
      friends: STUDENTS.filter(id => (this.friendships[id] ?? 0) >= 3).length }),
    grant: reward => {
      this.money += reward.money ?? 0;
      this.study += reward.study ?? 0;
      this.happiness = Math.min(100, this.happiness + (reward.happiness ?? 0));
      this.hunger = Math.min(100, this.hunger + (reward.hunger ?? 0));
      this.progress.stars += reward.stars ?? 0;
      this.refreshHud(false);
    },
    daily: key => this.daily('world:' + key),
    mark: key => this.flags.add(this.flagKey('world:' + key)),
    save: () => { this.save(); },
    toast: message => this.hud.toast(message),
    sound: note => this.sounds.play('reward', note),
    lesson: (title, ids, passed) => this.openLessons(title, ids, passed),
    wheel: () => { this.wheelUntil = this.clock + 9; this.hud.toast('Dönme dolap turu başladı. E ile turu bitirebilirsin.'); },
    bus: index => this.takeBus(index),
    kite: () => {
      if (this.loc.indoors) this.hud.toast('Uçurtma için açık havaya çık.');
      else { this.kiteUntil = this.clock + 12; this.hud.toast('Uçurtmanı uçuruyorsun!'); }
    }
  });
  private districts = new DistrictScene();
  private precipitation = new Precipitation();
  private wheelUntil = 0;
  private kiteUntil = 0;
  private stepSoundAt = 0;
  private lastPaint = -Infinity;
  private atmosphereFocus = new THREE.Vector3();
  private schoolRoutine: Routine | null = null;
  private friendships: FriendLevels = {};
  private town: TownScene;
  private traffic = new Traffic();
  private appearance: Appearance = { ...DEFAULT_APPEARANCE };
  private character: Character;
  private bike = new Bike();
  private locations = {} as Record<LocationId, Location>;
  private loc: Location;
  private mode: 'creator' | 'play' = 'creator';

  // Oyuncu
  private px = 0; private py = 0; private pz = 0;
  private vx = 0; private vz = 0; private vy = 0;
  private grounded = true; private coyote = 0; private jumpBuf = 0;
  private facing = 0;
  private riding = false;
  private crashCd = 0;
  private seat: { idx: number; since: number } | null = null;

  // Kamera
  private yaw = 0; private pitch = -0.28;
  private firstPerson = false;
  private camTarget = new THREE.Vector3();
  private camDist = 6.5;
  private creatorAngle = 0.6;

  // Durum
  private money = 150; private energy = 100; private hunger = 85; private happiness = 70; private study = 0;
  private minute = 420; private day = 0;
  private cart = new Map<string, number>();
  private board = new QuestBoard();
  private flags = new Set<string>();

  // Dünya
  private npcs: Npc[] = [];
  private currentNpc: Npc | null = null;
  private ballSim: BallSim;
  private ballMesh: THREE.Mesh;
  private ballHeld = false;
  private shots = 0; private made = 0;
  private racers: Racer[] = [];
  private racerViews: RacerView[] = [];
  private raceState: RaceState = 'idle';
  private raceT = 0; private raceCd = 0; private raceClean = 0; private lastCd = 4;
  private playerRace = new PlayerRace();
  private clock = 0;

  private transitionUntil = 0;
  private last = performance.now();
  private currentInteraction: Interaction | null = null;
  private bikeSpot = { x: -12, z: 11 };

  constructor(private canvas: HTMLCanvasElement) {
    const coarse = matchMedia('(pointer:coarse)').matches;
    if (coarse) document.body.classList.add('touch');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 520);
    this.atmosphere = new Atmosphere(this.scene, coarse ? 1024 : 2048);
    this.input = new Input(canvas);
    this.input.enabled = false;
    this.character = new Character(this.appearance);

    // Şehir
    this.town = buildTown();
    this.scene.add(this.town.group, this.traffic.group, this.bike.group, this.character.group, this.precipitation.group);
    this.town.group.add(this.districts.group);
    this.locations.town = {
      id: 'town', group: this.town.group, world: buildTownCollision(), interactions: [],
      bounds: [-TOWN_BOUND, TOWN_BOUND, -TOWN_BOUND, TOWN_BOUND], indoors: false
    };
    // İç mekanlar
    for (const id of Object.keys(ROOMS) as InteriorId[]) {
      const r = ROOMS[id];
      const group = id in DISTRICT_NAMES ? new THREE.Group() : buildRoom(r);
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
          run: () => this.runAction(it.action, it.product, it.destination)
        }))
      };
    }
    this.locations.home.group.add(this.districts.homePet);
    // Şehir etkileşimleri: bina kapıları, bisiklet, banklar
    for (const b of BUILDINGS) {
      this.locations.town.interactions.push({ name: b.doorName, x: b.doorX, z: b.doorZ, reach: 2.6, run: () => this.enter(b.id) });
    }
    const station = (name: string, x: number, z: number, action: string, enabled?: () => boolean) =>
      this.locations.town.interactions.push({ name, x, z, reach: 2.65, enabled, run: () => this.openDistrict(action) });
    TOWN_STATIONS.forEach(item => station(item.name, item.x, item.z, item.key));
    TREASURE_IDS.forEach(id => { const p = TREASURES[id]; station(p.name, p.x, p.z, 'treasure:' + id, () => !this.adventure.state.treasures.includes(id)); });
    GARDEN_PLOTS.forEach((p, i) => station('Bahçe toprağı', p.x, p.z, 'garden:' + i));
    CLEANUP_SPOTS.forEach((p, i) => station('Yerdeki çöpü al', p.x, p.z, 'clean:' + i, () => !this.daily('world:litter:' + i)));
    BUS_STOPS.forEach((p, i) => station('Okul servisi durağı', p.x, p.z, 'bus:' + i));
    this.syncDistricts();
    this.locations.town.interactions.push({ name: 'Bisiklet', x: this.bikeSpot.x, z: this.bikeSpot.z, reach: 2.4, run: () => this.mountBike() });
    BENCHES.forEach((b, i) => {
      if (i === 0) return; // 0. bankta Hasan Amca oturuyor
      this.locations.town.interactions.push({
        name: 'Bankta otur', x: b.x, z: b.z, reach: 1.7,
        box: { minX: b.x - 1.5, maxX: b.x + 1.5, minZ: b.z - 0.45, maxZ: b.z + 0.45, bottom: 0, top: 1 }, run: () => this.sit(i)
      });
    });
    this.bike.group.position.set(this.bikeSpot.x, 0, this.bikeSpot.z);
    this.bike.group.rotation.y = Math.PI / 2;

    // NPC'ler: kendi mekanının grubuna eklenir (başka yerdeyken görünmez)
    for (const def of NPCS) {
      const loc = this.locations[def.loc];
      const origin = def.loc === 'town' ? { x: 0, z: 0 } : { x: ROOMS[def.loc as InteriorId].cx, z: ROOMS[def.loc as InteriorId].cz };
      this.npcs.push(new Npc(def, origin, loc.group));
    }

    // Basketbol
    const sr = ROOMS.sports;
    this.ballSim = new BallSim({ cx: sr.cx, cz: sr.cz, w: sr.w, d: sr.d }, BALL_SPAWN.x, BALL_SPAWN.z);
    this.ballMesh = this.makeBall();
    this.locations.sports.group.add(this.ballMesh);
    this.addHoopRing();

    // Yarış rakipleri (görünmez başlar)
    for (let i = 0; i < 3; i++) {
      const looks = [{ shirt: 0xd34f43, hair: 0x2a2018 }, { shirt: 0x3d7fc9, hair: 0xd6a64c }, { shirt: 0x44a36b, hair: 0x171717 }][i];
      const char = new Character({ shirt: looks.shirt, hair: looks.hair, style: 'hoodie', accessory: 'cap' });
      const bike = new Bike();
      const group = new THREE.Group(); group.add(bike.group, char.group); group.visible = false;
      this.locations.town.group.add(group);
      this.racerViews.push({ char, bike, group });
    }

    this.loc = this.locations.town;
    this.px = SPAWN_TOWN.x; this.pz = SPAWN_TOWN.z; this.yaw = SPAWN_TOWN.yaw; this.facing = 0;
    this.character.group.position.set(this.px, 0, this.pz);
    this.snapCamera();
    this.applySettings(this.settings);
    document.getElementById('openCollection')!.addEventListener('click', () => this.openProgress('collection'));
    document.getElementById('openSettings')!.addEventListener('click', () => this.openProgress('settings'));
    document.getElementById('openSchool')!.addEventListener('click', () => this.openSchoolJournal());
    document.getElementById('openWorld')!.addEventListener('click', () => this.openWorldJournal());
    document.getElementById('minimapButton')!.addEventListener('click', () => {
      if (this.mode === 'play' && !this.dialogue.isOpen) this.map.toggle();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    addEventListener('pagehide', () => { this.save(); });
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.refreshHud(true);
    requestAnimationFrame(t => this.frame(t));
  }

  /* ------------------------------ Giriş ekranı ------------------------------ */

  /** Karakter oluşturucudan canlı önizleme. */
  setAppearance(a: Appearance): void {
    this.appearance = { ...a };
    this.scene.remove(this.character.group);
    this.character.dispose();
    this.character = new Character(this.appearance);
    this.scene.add(this.character.group);
    const pos = this.mode === 'creator' ? Game.PREVIEW : { x: this.px, z: this.pz };
    this.character.group.position.set(pos.x, this.mode === 'creator' ? 0 : this.py, pos.z);
    this.character.group.rotation.y = this.mode === 'creator' ? 0 : this.facing;
    this.character.setBodyVisible(this.mode === 'creator' || !this.firstPerson);
    this.hud.setPlayer(a.name);
  }

  start(appearance: Appearance, saved: SaveData | null): void {
    if (this.mode === 'play') return;
    this.saveSession = openSaveSession();
    this.mode = 'play';
    this.input.enabled = true;
    document.body.classList.remove('creating');
    this.camera.clearViewOffset();
    if (saved) this.restore(saved);
    this.setAppearance(appearance);
    this.snapCamera();
    this.board.sync(this.day);
    this.updateSchoolRoutine();
    this.refreshHud(true);
    this.hud.toast(saved ? `Tekrar hoş geldin, ${this.appearance.name}!` :
      `Hoş geldin ${this.appearance.name}! Anne ve Baba'dan görev alabilirsin. Harita için M.`);
    if (!this.save()) this.hud.toast('Bu tarayıcıda oyun kaydedilemedi.');
    void this.sounds.enable();
    this.canvas.focus();
  }

  saveBeforeTransfer(): boolean {
    return this.save();
  }

  private save(): boolean {
    if (this.mode !== 'play') return false;
    this.lastSave = this.clock;
    this.syncDistricts();
    const { Anne, Baba } = this.board.quests;
    const today = this.board.day === this.day;
    return this.saveSession.store({
      version: 1, appearance: this.appearance, day: this.day, minute: this.minute,
      loc: this.loc.id, x: this.px, y: this.py, z: this.pz, yaw: wrapA(this.yaw), pitch: this.pitch,
      facing: wrapA(this.facing), firstPerson: this.firstPerson,
      money: this.money, energy: this.energy, hunger: this.hunger, happiness: this.happiness, study: this.study,
      shots: this.shots, made: this.made, stars: this.progress.stars, badges: [...this.progress.badges],
      visited: [...this.progress.visited], flags: [...this.flags], friendships: this.friendships, adventure: this.adventure.state, cart: [...this.cart.keys()],
      bike: { x: this.bike.group.position.x, z: this.bike.group.position.z, rotation: wrapA(this.bike.group.rotation.y), riding: this.riding },
      quests: {
        Anne: today ? { state: Anne.state, progress: Anne.progress, purchased: Anne.purchased } : { state: 'offered', progress: 0 },
        Baba: today ? { state: Baba.state, progress: Baba.progress, purchased: Baba.purchased } : { state: 'offered', progress: 0 }
      }
    });
  }

  private restore(saved: SaveData): void {
    this.day = saved.day; this.minute = saved.minute;
    this.money = saved.money; this.energy = saved.energy; this.hunger = saved.hunger;
    this.happiness = saved.happiness; this.study = saved.study;
    this.shots = saved.shots; this.made = saved.made;
    this.progress.stars = saved.stars;
    saved.badges.forEach(badge => this.progress.badges.add(badge));
    saved.visited.forEach(id => this.progress.visited.add(id));
    this.flags = new Set(saved.flags);
    this.friendships = saved.friendships ?? {};
    this.adventure.restore(saved.adventure);
    for (const product of PRODUCTS) if (saved.cart.includes(product.name)) this.cart.set(product.name, product.price);
    this.board.sync(this.day);
    for (const giver of ['Anne', 'Baba'] as const) {
      const quest = this.board.quests[giver];
      const state = saved.quests[giver].state;
      quest.state = state;
      quest.progress = state === 'done' || state === 'claimed' ? quest.target :
        state === 'active' ? Math.min(quest.target - 1, saved.quests[giver].progress) : 0;
      if (quest.items && state === 'active') {
        // Older saves recorded only the count. Credit the first N requested products.
        const purchased = saved.quests[giver].purchased ?? quest.items.slice(0, quest.progress);
        quest.purchased = quest.items.filter(item => purchased.includes(item));
        quest.progress = quest.purchased.length;
      }
    }
    const id = (saved.loc === 'club' && saved.stars < REWARDS.club) || !this.adventure.canEnter(saved.loc) ? 'town' : saved.loc;
    const loc = this.locations[id];
    const [minX, maxX, minZ, maxZ] = loc.bounds;
    const safe = id === saved.loc && saved.x >= minX && saved.x <= maxX && saved.z >= minZ &&
      saved.z <= maxZ && !loc.world.collidesAt(saved.x, saved.z, saved.y, 0.4);
    const room = id === 'town' ? null : ROOMS[id];
    const position = safe ? saved : room ? roomEntry(room) : SPAWN_TOWN;
    this.switchTo(loc);
    if (room) this.atmosphere.setRoom(room.cx, room.cz, room.w, room.d, true);
    this.px = position.x; this.pz = position.z; this.py = safe ? saved.y : 0;
    this.grounded = this.py === loc.world.groundAt(this.px, this.pz, this.py, 0.4);
    this.yaw = safe ? saved.yaw : room ? 0 : SPAWN_TOWN.yaw;
    this.facing = safe ? saved.facing : room ? Math.PI : 0;
    this.pitch = saved.pitch;
    this.firstPerson = saved.firstPerson;
    this.riding = safe && loc.id === 'town' && saved.bike.riding;
    const parked = this.locations.town.world.collidesAt(saved.bike.x, saved.bike.z, 0, 0.4) ? this.bikeSpot : saved.bike;
    const bikeX = this.riding ? this.px : parked.x;
    const bikeZ = this.riding ? this.pz : parked.z;
    this.bike.group.position.set(bikeX, 0, bikeZ);
    this.bike.group.rotation.y = saved.bike.rotation;
    const bike = this.locations.town.interactions.find(it => it.name === 'Bisiklet')!;
    bike.x = bikeX; bike.z = bikeZ;
  }

  private openProgress(view: 'collection' | 'settings'): void {
    if (this.mode !== 'play' || this.dialogue.isOpen || this.progressUi.isOpen || performance.now() < this.transitionUntil) return;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    void this.sounds.enable();
    this.map.close();
    this.progressUi.show(view, this.progress, this.appearance, this.settings);
  }

  private applySettings(settings: Settings): void {
    this.settings = settings;
    this.sounds.volume = settings.volume;
    this.map.setMinimap(settings.minimap);
    const ratio = settings.quality === 'high' ? Math.min(Math.max(devicePixelRatio, 1.35), 2.5) :
      Math.min(devicePixelRatio, settings.quality === 'low' ? 1 : this.input.coarse ? 1.5 : 2);
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.shadowMap.enabled = settings.quality !== 'low';
    this.resize();
  }

  private award(id: BadgeId): void {
    if (!this.progress.earn(id)) return;
    const badge = BADGES[id];
    this.hud.toast(`Rozet kazandın: ${badge.title} · +${badge.stars} yıldız!`);
    this.sounds.play('reward');
  }

  /** Önizleme noktası: evden/ağaçlardan uzak açık çimen (kamera hiçbir şeyin içinden geçmesin). */
  private static readonly PREVIEW = { x: -40, z: 12 };

  private updateCreator(dt: number): void {
    const pp = Game.PREVIEW;
    this.creatorAngle += dt * 0.55;
    const a = this.creatorAngle, d = 5.4;
    this.camera.position.set(pp.x + Math.sin(a) * d, 2.5, pp.z + Math.cos(a) * d);
    this.camera.lookAt(pp.x, 1.35, pp.z);
    const w = innerWidth, h = innerHeight;
    if (w / h > 1) this.camera.setViewOffset(w, h, w * 0.17, 0, w, h);
    else this.camera.setViewOffset(w, h, 0, h * 0.2, w, h);
    this.character.group.position.set(pp.x, 0, pp.z);
    this.character.group.rotation.y = 0;
    this.character.update(dt, { speed: 0, running: false, grounded: true, vy: 0, riding: false });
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
    const menu = this.progressUi.isOpen || this.lessons.isOpen || this.schoolUi.isOpen || this.adventure.isOpen;
    if (!menu) {
      this.clock += dt;
      this.update(dt, now);
    } else this.adventure.updateTimer(dt);
    if (!menu || now - this.lastPaint > 100) {
      this.lastPaint = now;
      this.renderer.render(this.scene, this.camera);
    }
  }

  private update(dt: number, now: number): void {
    if (this.mode === 'creator') {
      this.traffic.update(dt);
      this.town.update(dt, this.traffic.sim.t);
      for (const n of this.npcs) if (n.loc === 'town') n.update(dt, null);
      this.updateCreator(dt);
      this.atmosphere.update(this.minute, new THREE.Vector3(Game.PREVIEW.x, 0, Game.PREVIEW.z), false);
      return;
    }

    const busy = now < this.transitionUntil;
    const talking = this.dialogue.isOpen;
    const uiBlock = busy || talking || this.map.isOpen || this.wheelUntil > this.clock;

    // Bakış
    const look = this.input.consumeLook();
    if (!uiBlock) {
      this.yaw -= look.x * 0.0026;
      this.pitch = Math.max(-1.15, Math.min(0.5, this.pitch - look.y * 0.002));
    }
    // Tuş olayları
    if (this.input.mapQueued) { this.input.mapQueued = false; if (!talking) this.map.toggle(); }
    if (this.input.escQueued) { this.input.escQueued = false; if (this.map.isOpen) this.map.close(); else if (talking) this.dialogue.close(); }
    if (this.input.digits.length) {
      const ds = this.input.digits.splice(0);
      if (talking) for (const d of ds) this.dialogue.choose(d - 1);
    }
    if (this.input.camQueued) {
      this.input.camQueued = false;
      this.firstPerson = !this.firstPerson;
      this.hud.toast(this.firstPerson ? 'Birinci şahıs kamera' : 'Üçüncü şahıs kamera');
    }
    if (this.input.jumpQueued) { this.input.jumpQueued = false; if (!uiBlock) this.jumpBuf = 0.12; }
    if (this.input.interactQueued) {
      this.input.interactQueued = false;
      if (this.wheelUntil > this.clock) { this.wheelUntil = 0; this.snapCamera(); }
      else if (talking) this.dialogue.advance();
      else if (!busy && !this.map.isOpen) this.interact();
    }
    if (this.lessons.isOpen || this.schoolUi.isOpen || this.adventure.isOpen) return;
    if (talking) this.dialogue.update(dt);

    // Oturma: hareket girdisi kalkmayı sağlar
    if (this.seat && !uiBlock) {
      const m = this.input.getMove();
      if (Math.hypot(m.x, m.z) > 0.5 || this.jumpBuf > 0) this.stand();
    }

    const countdown = this.raceState === 'countdown';
    const locked = uiBlock || !!this.seat || countdown;
    this.movePlayer(dt, !locked);
    if (this.seat) this.updateSeated(dt);

    // Trafik (yalnızca şehirde): araçlar oyuncuya da frenler
    this.crashCd = Math.max(0, this.crashCd - dt);
    if (this.loc.id === 'town') {
      const obs = [{ x: this.px, z: this.pz, r: this.riding ? 0.7 : 0.45 }];
      this.traffic.update(dt, obs);
      this.carCollisions();
    }
    this.town.update(dt, this.traffic.sim.t);

    // NPC'ler
    const here = this.npcs.filter(n => n.loc === this.loc.id);
    for (const n of here) n.update(dt, { x: this.px, z: this.pz });

    // Zaman ve ihtiyaçlar
    this.minute += dt * 1.5;
    if (this.minute >= 1440) { this.minute -= 1440; this.day++; }
    this.hunger = Math.max(0, this.hunger - dt * 0.035);
    if (this.board.sync(this.day) && this.day > 0) {
      this.flags.clear();
      this.adventure.dayChanged();
      this.syncDistricts();
      this.hud.toast('Yeni gün! Anne ve Baba yeni görevler hazırladı.');
    }

    if (!this.dialogue.isOpen) this.updateSchoolRoutine();
    this.updateBall(dt);
    this.updateRace(dt);
    this.updateInteraction();
    this.updateCamera(dt);
    const { season, weather } = this.adventure.conditions;
    const outdoors = !this.loc.indoors;
    this.town.setSeason(season);
    this.districts.update(dt, this.clock, !outdoors);
    this.districts.setKite(outdoors && this.clock < this.kiteUntil, this.clock, this.px, this.pz);
    this.precipitation.update(weather, outdoors, this.settings.quality === 'low', this.clock, this.px, this.pz);
    if (outdoors) this.adventure.trackTown(this.px, this.pz, this.clock);
    this.atmosphere.update(this.minute, this.atmosphereFocus.set(this.px, this.py, this.pz), !outdoors, weather);
    this.map.draw({ ...this.mapCoordinates(), dirX: Math.sin(this.facing), dirZ: Math.cos(this.facing), indoors: this.loc.indoors, place: LOC_NAMES[this.loc.id] }, this.clock);
    this.refreshHud(false);
    if (this.clock - this.lastSave >= 8) this.save();
  }

  private mapCoordinates(): { x: number; z: number } {
    if (!this.loc.indoors) return { x: this.px, z: this.pz };
    const buildingId = campusDoor(this.loc.id) ? 'school' : this.loc.id;
    const building = BUILDINGS.find(item => item.id === buildingId)!;
    return { x: building.doorX, z: building.doorZ };
  }

  /* ------------------------------ Oyuncu ------------------------------ */

  private movePlayer(dt: number, allowInput: boolean): void {
    const m = allowInput ? this.input.getMove() : { x: 0, z: 0 };
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const wantRun = allowInput && this.input.running && this.energy > 0;
    const speed = this.riding ? 12 : wantRun ? 9 : 5.2;
    const dx = (fx * m.z + rx * m.x), dz = (fz * m.z + rz * m.x);
    const k = Math.min(1, (this.grounded ? 14 : 4) * dt);
    if (this.seat) { this.vx = this.vz = 0; return; }
    this.vx += (dx * speed - this.vx) * k;
    this.vz += (dz * speed - this.vz) * k;
    const radius = this.riding ? 0.65 : 0.4;
    const w = this.loc.world;

    const r = w.move(this.px, this.pz, this.py, this.vx * dt, this.vz * dt, radius);
    if (r.hit) {
      this.vx = (r.x - this.px) / Math.max(dt, 1e-6);
      this.vz = (r.z - this.pz) / Math.max(dt, 1e-6);
    }
    this.px = r.x; this.pz = r.z;
    // NPC ve rakip bisikletçilerle çakışma: dairesel itme
    const push = (cx: number, cz: number, rr: number) => {
      const ddx = this.px - cx, ddz = this.pz - cz, d = Math.hypot(ddx, ddz), min = radius + rr;
      if (d < min && d > 1e-4) { this.px += (ddx / d) * (min - d); this.pz += (ddz / d) * (min - d); }
    };
    for (const n of this.npcs) if (n.loc === this.loc.id && n.blocking) push(n.x, n.z, NPC_RADIUS);
    if (this.loc.id === 'town' && this.raceState !== 'idle') for (const v of this.racerViews) push(v.group.position.x, v.group.position.z, 0.7);
    const [minX, maxX, minZ, maxZ] = this.loc.bounds;
    this.px = Math.max(minX, Math.min(maxX, this.px));
    this.pz = Math.max(minZ, Math.min(maxZ, this.pz));

    // Dikey
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.coyote = this.grounded ? 0.1 : Math.max(0, this.coyote - dt);
    if (this.jumpBuf > 0 && this.coyote > 0 && !this.riding) {
      this.vy = 7.2; this.grounded = false; this.coyote = 0; this.jumpBuf = 0;
      this.sounds.play('jump');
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
      this.facing += wrapA(target - this.facing) * Math.min(1, (this.riding ? 7 : 15) * dt);
    }
    if (wantRun && hs > 1 && !this.riding) this.energy = Math.max(0, this.energy - dt * 1.5);

    const g = this.character.group;
    g.position.set(this.px, this.py + (this.riding ? 0.35 : 0), this.pz);
    g.rotation.y = this.facing;
    if (this.grounded && hs > 1.3 && !this.riding && this.clock > this.stepSoundAt) {
      this.stepSoundAt = this.clock + (wantRun ? 0.25 : 0.43);
      this.sounds.play('step');
    }
    this.character.update(dt, { speed: hs, running: wantRun, grounded: this.grounded, vy: this.vy, riding: this.riding, holdingBall: this.ballHeld });
    if (this.riding) {
      this.bike.group.position.set(this.px, this.py, this.pz);
      this.bike.group.rotation.y = this.facing;
      this.bike.spin(hs * dt);
    }

    // Kapı boşluğundan çıkış: çıkış çizgisini geçince şehre dön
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
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      const pushX = (b.maxX - b.minX) / 2 + radius - Math.abs(this.px - cx);
      const pushZ = (b.maxZ - b.minZ) / 2 + radius - Math.abs(this.pz - cz);
      let ox = 0, oz = 0;
      if (pushX < pushZ) ox = Math.sign(this.px - cx || 1) * pushX; else oz = Math.sign(this.pz - cz || 1) * pushZ;
      const r = this.loc.world.move(this.px, this.pz, this.py, ox, oz, radius);
      this.px = r.x; this.pz = r.z;
      if (this.crashCd <= 0 && c.sim.v > 1.5) {
        const n = Math.hypot(ox, oz) || 1;
        this.vx = (ox / n) * (4 + c.sim.v * 0.5); this.vz = (oz / n) * (4 + c.sim.v * 0.5); this.vy = 4; this.grounded = false;
        this.energy = Math.max(0, this.energy - 8);
        if (this.raceState !== 'idle') this.cancelRace('Yarış iptal oldu.');
        if (this.riding) this.dismount(true);
        this.crashCd = 2.2;
        this.hud.toast('Araba çarptı! Kırmızı ışıkta bekle, yaya geçidini kullan.');
      }
    }
  }

  /* ------------------------------ Kamera ------------------------------ */

  private snapCamera(): void {
    this.camTarget.set(this.px, this.py + 1.9, this.pz);
    this.camDist = this.loc.indoors ? 4.4 : 6.5;
  }

  private updateCamera(dt: number): void {
    if (this.wheelUntil > this.clock) {
      this.districts.cabinPosition(this.camera.position);
      this.camera.position.y += 0.65;
      this.camera.lookAt(-40, 1.8, 25);
      return;
    }
    const cosP = Math.cos(this.pitch), sinP = Math.sin(this.pitch);
    const lx = -Math.sin(this.yaw) * cosP, lz = -Math.cos(this.yaw) * cosP;
    const lift = this.seat ? -0.3 : 0;
    const target = new THREE.Vector3(this.px, this.py + (this.riding ? 2.3 : 1.9) + lift, this.pz);
    this.camTarget.lerp(target, 1 - Math.exp(-22 * dt));
    if (this.firstPerson) {
      this.character.setBodyVisible(false);
      this.camera.position.set(this.px + lx * 0.2, this.py + (this.riding ? 2.2 : 2.05) + lift, this.pz + lz * 0.2);
      this.camera.lookAt(this.camera.position.x + lx * 10, this.camera.position.y + sinP * 10, this.camera.position.z + lz * 10);
      return;
    }
    const desired = this.loc.indoors ? 4.4 : 6.5;
    const hit = this.loc.world.raycast(target.x, target.y, target.z, -lx, -sinP, -lz, desired + 0.4);
    const allowed = Math.max(0.05, Math.min(desired, hit - 0.3));
    this.camDist = allowed < this.camDist ? allowed : this.camDist + (allowed - this.camDist) * (1 - Math.exp(-4 * dt));
    this.camDist = Math.min(this.camDist, allowed);
    this.character.setBodyVisible(this.camDist > 1.3);
    const t = this.camTarget;
    let cy = t.y - sinP * this.camDist;
    cy = Math.max(0.4, this.loc.indoors ? Math.min(cy, 3.6) : cy);
    this.camera.position.set(t.x - lx * this.camDist, cy, t.z - lz * this.camDist);
    this.camera.lookAt(t.x, t.y - 0.25, t.z);
  }

  /* ------------------------------ Etkileşim ------------------------------ */

  private npcNear(): Npc | null {
    let best: Npc | null = null, bd = 2.7;
    for (const n of this.npcs) {
      if (n.loc !== this.loc.id) continue;
      const d = Math.hypot(this.px - n.x, this.pz - n.z);
      if (d < bd) { best = n; bd = d; }
    }
    return best;
  }

  private updateInteraction(): void {
    let best: Interaction | null = null, bd = Infinity;
    for (const it of this.loc.interactions) {
      if (it.enabled && !it.enabled()) continue;
      const d = it.box ? distToBox(this.px, this.pz, it.box) : Math.hypot(this.px - it.x, this.pz - it.z);
      if (d <= it.reach && d < bd) { best = it; bd = d; }
    }
    if (this.riding && best && best.name === 'Bisiklet') best = null;
    // NPC'ler (hareketli olduklarından ayrıca): daha yakınsa onlar öncelikli
    const npc = this.npcNear();
    let nd = Infinity;
    if (npc) nd = Math.hypot(this.px - npc.x, this.pz - npc.z);
    this.currentNpc = null;
    let label: string | null = null;
    if (!this.seat && !this.ballHeld) {
      if (npc && nd < bd + 0.6) { this.currentNpc = npc; label = `${npc.def.name} ile konuş`; best = null; }
      else if (best) label = best.name;
      // Basketbol topu: yerdeyse ve yakınsa al
      if (!this.currentNpc && this.loc.id === 'sports' && !this.riding) {
        const s = this.ballSim.s;
        if (Math.hypot(this.px - s.x, this.pz - s.z) < 2.0 && s.y < 1.4) { label = 'Basketbol topunu al'; best = null; }
      }
    }
    this.currentInteraction = best;
    if (this.seat) label = 'Kalk';
    else if (this.ballHeld) label = 'Şut at';
    else if (this.riding && !label && this.loc.id === 'town') label = 'Bisikletten in';
    this.hud.setPrompt(label, label ? promptIcon(label) : undefined);
    this.updateStatus();
  }

  private interact(): void {
    this.updateInteraction(); // taze yakınlık hesabı (önceki kareye güvenme)
    if (this.seat) { this.stand(); return; }
    if (this.ballHeld) { this.shootBasket(); return; }
    if (this.currentNpc) { this.talk(this.currentNpc); return; }
    if (this.loc.id === 'sports' && !this.riding) {
      const s = this.ballSim.s;
      if (Math.hypot(this.px - s.x, this.pz - s.z) < 2.0 && s.y < 1.4) { this.pickBall(); return; }
    }
    if (this.riding) {
      if (this.currentInteraction && this.currentInteraction.name !== 'Bisiklet') { /* bisikletteyken kapı/mobilya kullanılamaz */ }
      this.dismount(false); return;
    }
    if (this.currentInteraction) this.currentInteraction.run();
    else this.hud.toast('Yakında etkileşime geçebileceğin bir nesne yok.');
  }

  private updateStatus(): void {
    if (this.seat) this.hud.setStatus('🪑 Dinleniyorsun · enerji azar azar doluyor · E ile kalk');
    else if (this.ballHeld) this.hud.setStatus('🏀 Potaya bak (yeşil nişan) ve E ile şut at');
    else this.hud.setStatus(null);
  }

  private flagKey(k: string): string { return `${this.day}:${k}`; }

  private talk(npc: Npc): void {
    npc.talking = true;
    const student = STUDENTS.find(id => id === npc.def.id);
    const node = buildDialogue(npc.def, {
      friend: student ? this.studentDialogue(student) : undefined,
      day: this.day, playerName: this.appearance.name, quests: this.board, riding: this.riding,
      flag: k => this.flags.has(this.flagKey(k)),
      setFlag: k => {
        this.flags.add(this.flagKey(k));
        if (k === 'quiz') this.award('quiz');
      },
      grant: g => {
        if (g.money) this.money += g.money;
        if (g.study) this.study += g.study;
        if (g.happy) this.happiness = Math.min(100, this.happiness + g.happy);
        if (g.hunger) this.hunger = Math.min(100, this.hunger + g.hunger);
      },
      openLessons: () => this.openLessons('Ayşe Öğretmen’in dersleri', SCHOOL_LESSONS),
      openAssignment: () => this.openTeacherAssignment(),
      startRace: () => this.requestRace(),
      toast: m => this.hud.toast(m)
    });
    this.vx = this.vz = 0;
    this.dialogue.start(node, () => { npc.talking = false; }, speakerMeta(npc.def));
  }

  private event(ev: QuestEvent): void {
    const completed = this.board.onEvent(ev);
    for (const q of completed) {
      this.progress.stars++;
      this.hud.toast(`Görev tamamlandı: ${q.title}! 1 yıldız kazandın. Para ödülü için ${q.giver} ile konuş.`);
    }
    if (completed.length) this.award('quest');
  }

  private runAction(a: ActionId, product?: string, destination?: CampusRoomId): void {
    switch (a) {
      case 'exit': this.leave(); break;
      case 'district': if (product) this.openDistrict(product); return;
      case 'buy': this.buy(product!); break;
      case 'checkout': this.checkout(); break;
      case 'sleep': this.sleep(); break;
      case 'study':
        if (this.energy < 12) { this.hud.toast('Çok yorgunsun. Önce yatağında uyu veya bankta dinlen.'); break; }
        this.energy -= 12; this.study++; this.event({ t: 'study' }); this.hud.toast('Masaya oturup ders çalıştın. Öğrenme puanı +1.'); break;
      case 'play':
        if (this.energy < 8) { this.hud.toast('Oyun oynayacak enerjin kalmadı. Biraz uyu.'); break; }
        this.energy -= 8; this.happiness = Math.min(100, this.happiness + 18); this.hud.toast('Konsolun başında oyun oynadın. Mutluluk arttı!'); break;
      case 'board': this.openLessons('Akıllı tahta', BOARD_ACTIVITIES); return;
      case 'campus': if (destination) this.enter(destination); return;
      case 'science': this.openLessons('Deney tezgâhı', ['science']); return;
      case 'language': this.openLessons('Dil etkinlik masası', ['turkish', 'english']); return;
      case 'canteen':
        this.prepareSchoolModal();
        this.schoolUi.canteen(() => ({ money: this.money, hunger: this.hunger }), index => this.purchaseSnack(index));
        return;
      case 'recess': this.openRecess(); return;
      case 'read': this.openLessons('Okuma masası', ['library']); return;
      case 'sport':
        if (this.energy < 8) { this.hud.toast('Spor için enerjin yok. Biraz dinlen.'); break; }
        this.energy -= 8; this.happiness = Math.min(100, this.happiness + 12); this.event({ t: 'sport' }); this.hud.toast('Spor yaptın. Mutluluk arttı.'); break;
    }
    if (a !== 'exit') this.save();
  }

  private openLessons(title: string, activities: readonly ActivityId[], passed?: () => string): void {
    if (this.lessons.isOpen || this.progressUi.isOpen || performance.now() < this.transitionUntil) return;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.map.close();
    this.vx = this.vz = 0;
    void this.sounds.enable();
    this.lessons.show({
      title, activities, day: this.day,
      rewarded: id => this.flags.has(this.flagKey('lesson:' + id)),
      complete: id => [this.finishLesson(id), passed?.()].filter(Boolean).join(' ')
    });
  }

  private openTeacherAssignment(): void {
    const lessons = ['math', 'turkish', 'english', 'science', 'puzzle'] as const;
    const activity = lessons[this.day % lessons.length];
    this.openLessons('Günlük öğretmen görevi · ' + ACTIVITIES[activity].name, [activity], () => {
      if (this.daily('teacher-assignment')) return 'Öğretmenin ödülünü bugün aldın.';
      this.flags.add(this.flagKey('teacher-assignment'));
      this.money += 5; this.study++;
      this.refreshHud(false);
      this.save();
      return 'Öğretmenin günlük görevi tamamlandı. +₺5 ve +1 ders puanı.';
    });
  }

  private finishLesson(id: ActivityId): string {
    const key = this.flagKey('lesson:' + id);
    const reward = activityReward(id, this.flags.has(key));
    if (!reward) return 'Çok iyi! Bugünün ödülünü daha önce kazandın.';
    this.flags.add(key);
    this.study += reward.study;
    this.money += reward.money;
    if (id !== 'memory' && id !== 'puzzle') this.event({ t: 'study' });
    this.sounds.play('reward');
    this.refreshHud(false);
    const saved = this.save();
    return `Başardın! +${reward.study} ders puanı ve ₺${reward.money}.` +
      (saved ? '' : ' Oyun kaydedilemedi, tarayıcı depolamasını kontrol et.');
  }

  private onCampus(): boolean { return this.loc.id === 'school' || !!campusDoor(this.loc.id); }

  private updateSchoolRoutine(): void {
    const routine = schoolPeriod(this.minute).routine;
    if (routine === this.schoolRoutine) return;
    this.schoolRoutine = routine;
    for (const npc of this.npcs) {
      const id = STUDENTS.find(student => student === npc.def.id);
      if (!id) continue;
      const spot = studentSpot(id, routine) ?? npc.def;
      const room = ROOMS[spot.loc as InteriorId];
      npc.place(spot, { x: room.cx, z: room.cz }, this.locations[spot.loc].group);
    }
  }

  private prepareSchoolModal(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.map.close();
    this.vx = this.vz = 0;
    void this.sounds.enable();
  }

  private openSchoolJournal(): void {
    if (this.mode !== 'play' || this.dialogue.isOpen || this.progressUi.isOpen || this.lessons.isOpen ||
        this.schoolUi.isOpen || performance.now() < this.transitionUntil) return;
    this.prepareSchoolModal();
    const period = schoolPeriod(this.minute);
    const next = this.onCampus() ? period.next : undefined;
    this.schoolUi.journal(period.label, next, this.friendships, id => this.friendTaskStatus(id), () => {
      if (next === undefined || !this.onCampus()) return;
      this.minute = next;
      this.updateSchoolRoutine();
      this.refreshHud(false);
      this.sounds.play('sample');
      this.save();
    });
  }

  private daily(key: string): boolean { return this.flags.has(this.flagKey(key)); }

  private growFriend(id: StudentId, amount: number): string {
    const previous = this.friendships[id] ?? 0;
    const updated = Math.min(FRIEND_LEVEL_MAX, previous + amount);
    this.friendships[id] = updated;
    return updated > previous ? ` Arkadaşlık +${updated - previous}.` : '';
  }

  private friendTaskStatus(id: StudentId): string {
    if (this.daily('help-done:' + id)) return 'Bugünkü yardım tamamlandı.';
    if (!this.daily('help-active:' + id)) return 'Yardım etmek için onunla konuş.';
    if (this.daily(FRIENDS[id].goal)) return 'Görevi teslim etmek için onunla konuş.';
    return FRIENDS[id].task;
  }

  private studentDialogue(id: StudentId) {
    const profile = FRIENDS[id];
    return {
      status: () => friendLabel(this.friendships[id] ?? 0),
      taskLabel: () => this.daily('help-done:' + id) ? 'Bugünkü yardım' :
        this.daily('help-active:' + id) ? 'Yardım görevini konuş' : 'Yardım edeyim mi?',
      greet: () => {
        if (this.daily('greet:' + id)) return 'Bugün yeniden görüşmek güzel!';
        this.flags.add(this.flagKey('greet:' + id));
        return profile.trait + ' · Biraz sohbet ettiniz.' + this.growFriend(id, 1);
      },
      help: () => {
        if (this.daily('help-done:' + id)) return 'Bugün bana yardım ettin. Çok teşekkür ederim!';
        if (!this.daily('help-active:' + id)) {
          this.flags.add(this.flagKey('help-active:' + id));
          return 'Olur, birlikte yapabiliriz! ' + profile.task;
        }
        if (!this.daily(profile.goal)) return 'Görev bitince yeniden konuşalım. ' + profile.task;
        this.flags.add(this.flagKey('help-done:' + id));
        const progress = this.growFriend(id, 2);
        this.happiness = Math.min(100, this.happiness + 5);
        this.sounds.play('reward');
        return 'Teşekkür ederim! Mutluluk +5.' + progress;
      },
      play: this.loc.id === 'recess' && isBreak(schoolPeriod(this.minute).routine) ? () => this.openRecess([id]) : undefined
    };
  }

  private purchaseSnack(index: number): string {
    const item = CANTEEN_MENU[index];
    const result = buySnack(this.money, this.hunger, item);
    if (!result.ok) return result.message;
    this.money = result.money;
    this.hunger = result.hunger;
    this.refreshHud(false);
    return item.name + ' aldın.' + (this.save() ? '' : ' Oyun kaydedilemedi.');
  }

  private openRecess(guests?: readonly StudentId[]): void {
    if (!isBreak(schoolPeriod(this.minute).routine)) {
      this.hud.toast('Oyun masası teneffüste açılıyor. Okul menüsünden sonraki zili bekleyebilirsin.');
      return;
    }
    this.prepareSchoolModal();
    const students = guests ?? STUDENTS.filter(id => this.npcs.some(npc => npc.def.id === id && npc.loc === 'recess'));
    const friday = this.day % 7 === 4 && this.minute >= 870 && this.minute < 890;
    const celebration = friday ? () => {
      if (this.daily('class-party')) return 'Bugünkü kutlamaya katıldın.';
      this.flags.add(this.flagKey('class-party'));
      this.happiness = Math.min(100, this.happiness + 12);
      this.refreshHud(false);
      this.sounds.play('reward');
      this.save();
      return 'Arkadaşlarınla haftayı kutladın. Mutluluk +12!';
    } : null;
    this.schoolUi.recess(students, celebration, (id, mode) => this.startRecess(id, mode, guests));
  }

  private startRecess(id: StudentId, mode: RecessMode, guests?: readonly StudentId[]): void {
    this.schoolUi.playRecess(id, new RecessGame(mode, this.day, id), () => {
      this.flags.add(this.flagKey('recess-game'));
      let message = 'Birlikte oynadınız!';
      if (!this.daily('played:' + id)) {
        this.flags.add(this.flagKey('played:' + id));
        message += this.growFriend(id, 1);
        this.happiness = Math.min(100, this.happiness + 4);
        message += ' Mutluluk +4.';
      }
      this.sounds.play('reward');
      this.refreshHud(false);
      return message + (this.save() ? '' : ' Oyun kaydedilemedi.');
    }, () => this.openRecess(guests));
  }

  private syncDistricts(): void {
    this.districts.sync(this.adventure.state, this.day, index => this.daily('world:litter:' + index));
  }

  private openWorldJournal(): void {
    if (this.mode !== 'play' || this.dialogue.isOpen || this.progressUi.isOpen || this.schoolUi.isOpen || this.lessons.isOpen ||
        this.adventure.isOpen || this.wheelUntil > this.clock || performance.now() < this.transitionUntil) return;
    this.prepareSchoolModal();
    this.adventure.journal();
  }

  private openDistrict(action: string): void {
    if (this.riding) { this.hud.toast('Önce bisikletten in.'); return; }
    this.prepareSchoolModal();
    this.adventure.interact(action);
  }

  private takeBus(index: number): void {
    const stop = BUS_STOPS[index];
    if (!stop || this.loc.indoors) return;
    this.transition(() => {
      this.px = stop.x; this.pz = stop.z; this.py = 0;
      this.vx = this.vy = this.vz = 0;
      this.character.group.position.set(this.px, this.py, this.pz);
      this.snapCamera();
      this.hud.toast(stop.name + ' durağına geldin.');
      this.save();
    });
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
    const items = [...this.cart.keys()];
    this.hud.toast('Alışveriş tamamlandı! ' + this.cart.size + ' ürün için ₺' + total + ' ödedin.');
    this.cart.clear();
    this.event({ t: 'checkout', items });
  }

  private sleep(): void {
    const nextDay = this.minute >= 420;
    if (nextDay) this.day++;
    this.minute = 420; this.energy = 100; this.hunger = Math.max(0, this.hunger - 8);
    this.hud.toast(nextDay ? 'Yeni bir gün başladı! Saat 07.00’de uyandın.' : 'Dinlendin! Saat 07.00’de uyandın.');
  }

  /* ------------------------------ Bank ------------------------------ */

  private sit(idx: number): void {
    if (this.riding) { this.hud.toast('Önce bisikletten in.'); return; }
    const b = BENCHES[idx];
    this.seat = { idx, since: this.clock };
    this.px = b.x; this.pz = b.z - 0.02; this.py = 0; this.vx = this.vz = 0; this.vy = 0;
    this.facing = Math.PI;
    this.hud.toast('Banka oturdun. Enerjin azar azar dolacak.');
  }

  private updateSeated(dt: number): void {
    if (!this.seat) return;
    this.energy = Math.min(100, this.energy + dt * 1.6);
    this.happiness = Math.min(100, this.happiness + dt * 0.2);
    const g = this.character.group;
    g.position.set(this.px, BENCH_TOP - 0.8 + 0.05, this.pz);
    g.rotation.y = this.facing;
    this.character.update(dt, { speed: 0, running: false, grounded: true, vy: 0, riding: false, seated: true });
  }

  private stand(): void {
    if (!this.seat) return;
    const b = BENCHES[this.seat.idx], secs = this.clock - this.seat.since;
    // Banktan kalkış: önüne (−z), olmazsa arkasına
    for (const dz of [-1.25, 1.25, -1.6]) {
      if (!this.loc.world.collidesAt(b.x, b.z + dz, 0, 0.42)) { this.px = b.x; this.pz = b.z + dz; break; }
    }
    this.seat = null; this.py = 0;
    this.event({ t: 'bench', seconds: secs });
    this.save();
    if (secs >= 6) this.hud.toast(`${Math.round(secs)} sn dinlendin, enerjin arttı.`);
  }

  /* ------------------------------ Basketbol ------------------------------ */

  private makeBall(): THREE.Mesh {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#e8772a'; c.fillRect(0, 0, 128, 64);
    c.strokeStyle = '#2a1608'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, 32); c.lineTo(128, 32); c.moveTo(64, 0); c.lineTo(64, 64); c.moveTo(32, 0); c.bezierCurveTo(48, 20, 48, 44, 32, 64); c.moveTo(96, 0); c.bezierCurveTo(80, 20, 80, 44, 96, 64); c.stroke();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    m.castShadow = true;
    return m;
  }

  private addHoopRing(): void {
    const r = ROOMS.sports;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(HOOP.radius, 0.04, 8, 28), new THREE.MeshStandardMaterial({ color: 0xe5702f, roughness: 0.5 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(r.cx + HOOP.x, HOOP.y, r.cz + HOOP.z);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(HOOP.radius, HOOP.radius * 0.6, 0.5, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.6 }));
    net.position.set(r.cx + HOOP.x, HOOP.y - 0.25, r.cz + HOOP.z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.55), new THREE.MeshStandardMaterial({ color: 0x394656 }));
    arm.position.set(r.cx + HOOP.x, HOOP.y, r.cz + HOOP.z - HOOP.radius - 0.2);
    this.locations.sports.group.add(ring, net, arm);
  }

  private pickBall(): void {
    this.ballHeld = true; this.ballSim.s.resting = true; this.ballSim.s.vx = this.ballSim.s.vy = this.ballSim.s.vz = 0;
    this.hud.toast('Topu aldın. Potaya bak, nişan yeşil olunca E ile şut at!');
  }

  private shootBasket(): void {
    this.ballHeld = false;
    const info = shootBall(this.ballSim, { x: this.px, y: this.py + 1.75, z: this.pz }, this.yaw, Math.random);
    this.facing = this.yaw + Math.PI;
    this.shots++;
    const a = Math.abs(info.err);
    this.hud.toast(a < 0.1 ? 'Mükemmel nişan!' : a < 0.22 ? 'İyi nişan…' : 'Potadan uzağa bakıyordun.');
  }

  private updateBall(dt: number): void {
    const inGym = this.loc.id === 'sports';
    this.ballMesh.visible = inGym;
    if (!inGym) { if (this.ballHeld) this.ballHeld = false; this.hud.setAim(null); return; }
    const s = this.ballSim.s;
    if (this.ballHeld) {
      const bob = this.seat ? 0 : Math.abs(Math.sin(this.clock * 9)) * 0.25 * Math.min(1, Math.hypot(this.vx, this.vz) / 4);
      s.x = this.px + Math.sin(this.facing) * 0.55; s.z = this.pz + Math.cos(this.facing) * 0.55; s.y = this.py + 1.1 + bob;
      // Nişan göstergesi: bakış yönü ile pota yönü
      const r = ROOMS.sports;
      const bearing = Math.atan2(-(r.cx + HOOP.x - this.px), -(r.cz + HOOP.z - this.pz));
      this.hud.setAim(Math.abs(wrapA(this.yaw - bearing)) < 0.22);
    } else {
      this.hud.setAim(null);
      const sc = this.ballSim.step(dt);
      if (sc > 0) {
        this.made++; this.money += 3; this.happiness = Math.min(100, this.happiness + 4);
        this.hud.banner('SAYI! 🏀<small>+₺3</small>', 1100);
        this.sounds.play('basket');
        this.event({ t: 'basket' });
        this.award('basket');
        this.save();
      }
    }
    this.ballMesh.position.set(s.x, s.y, s.z);
    this.ballMesh.rotation.x += dt * 4; this.ballMesh.rotation.z += dt * 2;
  }

  /* ------------------------------ Bisiklet yarışı ------------------------------ */

  private requestRace(): string | null {
    if (this.raceState !== 'idle') return 'Zaten bir yarıştasın!';
    if (!this.riding) return 'Yarışa kendi bisikletinle katılmalısın. Önce bisikletine bin, sonra benimle konuş.';
    this.beginRace();
    return null;
  }

  private beginRace(): void {
    this.racers = makeRacers(this.day);
    this.playerRace = new PlayerRace();
    this.raceT = 0; this.raceCd = 3.99; this.lastCd = 4; this.raceState = 'countdown';
    const s = RACE.slots[RACE.playerSlot];
    this.px = s.x; this.pz = s.z; this.py = 0; this.vx = this.vz = 0;
    this.facing = Math.PI / 2; this.yaw = -Math.PI / 2; this.pitch = -0.25;
    this.snapCamera();
    this.racerViews.forEach(v => { v.group.visible = true; });
    this.placeRacers(0, true);
    this.hud.toast('Yarışa hazırlan! Rakipler: Rüzgar, Şimşek, Fırtına.');
  }

  private placeRacers(dt: number, atStart: boolean): void {
    this.racers.forEach((r, i) => {
      const v = this.racerViews[i];
      const p = atStart ? { x: RACE.slots[[0, 1, 3][i]].x, z: RACE.slots[[0, 1, 3][i]].z, yaw: Math.PI / 2 } : pathPoint(r.s, r.lateral);
      v.group.position.set(p.x, 0, p.z);
      v.group.rotation.y = p.yaw;
      v.char.group.position.y = 0.35;
      const sp = atStart || r.finishTime !== null ? 0 : r.base;
      v.char.update(dt, { speed: sp, running: false, grounded: true, vy: 0, riding: true });
      v.bike.spin(sp * dt);
    });
  }

  private cancelRace(msg: string): void {
    this.raceState = 'idle'; this.racerViews.forEach(v => { v.group.visible = false; });
    this.hud.setRace(null); this.hud.toast(msg);
  }

  private updateRace(dt: number): void {
    if (this.raceState === 'idle') return;
    if (!this.riding && this.raceState !== 'finished') { this.cancelRace('Bisikletten indin, yarış iptal edildi.'); return; }
    if (this.raceState === 'countdown') {
      this.raceCd -= dt;
      const n = Math.ceil(this.raceCd);
      if (n !== this.lastCd && n >= 1 && n <= 3) { this.lastCd = n; this.hud.banner(String(n), 800); }
      this.placeRacers(dt, true);
      if (this.raceCd <= 0) { this.raceState = 'racing'; this.hud.banner('BAŞLA! 🚲', 900); }
      this.hud.setRace('🏁 Hazır ol…');
      return;
    }
    if (this.raceState === 'racing') {
      this.raceT += dt;
      for (const r of this.racers) stepRacer(r, dt, this.raceT);
      this.playerRace.update(this.px, this.pz, this.raceT);
      const prog = this.playerRace.progress(this.px, this.pz);
      const place = placeOf(prog, this.playerRace.finishTime, this.racers);
      const lap = Math.min(RACE.laps, Math.floor(this.playerRace.passed / RACE.waypoints.length) + 1);
      this.hud.setRace(`🏁 Tur ${lap}/${RACE.laps} · Sıra ${place}/4 · ${this.raceT.toFixed(1)} sn`);
      this.placeRacers(dt, false);
      if (this.playerRace.passed >= CHECKPOINTS && this.playerRace.finishTime !== null) {
        const fp = placeOf(0, this.playerRace.finishTime, this.racers);
        const prize = prizeFor(fp, this.day);
        this.money += prize; this.happiness = Math.min(100, this.happiness + 10);
        this.event({ t: 'race', place: fp });
        this.hud.banner(`${fp}. oldun! 🏆<small>+₺${prize} · ${this.playerRace.finishTime.toFixed(1)} sn</small>`, 3500);
        this.raceState = 'finished'; this.raceClean = 6;
        this.award('race');
        this.save();
      }
      return;
    }
    // finished: rakipler bitirsin, sonra temizle
    this.raceT += dt;
    for (const r of this.racers) stepRacer(r, dt, this.raceT);
    this.placeRacers(dt, false);
    this.raceClean -= dt;
    this.hud.setRace('🏁 Yarış bitti');
    if (this.raceClean <= 0) { this.raceState = 'idle'; this.racerViews.forEach(v => { v.group.visible = false; }); this.hud.setRace(null); }
  }

  /* ------------------------------ Bisiklet ------------------------------ */

  private mountBike(): void {
    if (this.loc.id !== 'town') return;
    this.riding = true;
    this.hud.toast('Bisiklete bindin! WASD ile sür, E ile in. Yarış için Yarış Görevlisi Selin ile konuş.');
  }

  private dismount(crash: boolean): void {
    this.riding = false;
    if (!crash) this.hud.toast('Bisikletten indin.');
    this.bike.group.position.y = 0;
    const it = this.locations.town.interactions.find(i => i.name === 'Bisiklet');
    if (it) { it.x = this.bike.group.position.x; it.z = this.bike.group.position.z; }
  }

  /* ------------------------------ Mekan geçişleri ------------------------------ */

  private enter(id: InteriorId, destination?: { x: number; z: number; yaw: number }): void {
    if (!this.adventure.canEnter(id)) { this.hud.toast('Gözlem evi için iki hazine ve altı yıldız gerekli.'); return; }
    if (id === 'club' && this.progress.stars < REWARDS.club) {
      this.hud.toast(`Kulüp evi ${REWARDS.club} yıldızla açılır. Günlük görevlerden yıldız kazanabilirsin.`);
      return;
    }
    if (this.riding) { this.hud.toast('Önce bisikletten in.'); return; }
    this.transition(() => {
      const r = ROOMS[id], e = destination ?? roomEntry(r);
      this.switchTo(this.locations[id]);
      this.px = e.x; this.pz = e.z; this.py = 0; this.vx = this.vz = this.vy = 0;
      this.yaw = destination?.yaw ?? 0; this.facing = wrapA(this.yaw + Math.PI);
      this.atmosphere.setRoom(r.cx, r.cz, r.w, r.d, true);
      this.snapCamera();
      this.hud.toast(r.welcome);
      this.sounds.play('door');
      this.adventure.visit(id);
      if (EXPLORATION_PLACES.some(place => place === id)) {
        this.progress.visited.add(id);
        if (this.progress.visited.size === EXPLORATION_PLACES.length) this.award('explorer');
      }
      this.save();
    });
  }

  private leave(): void {
    if (!this.loc.indoors || performance.now() < this.transitionUntil) return;
    const id = this.loc.id as InteriorId;
    const campus = campusDoor(id);
    if (campus) {
      const side = Math.sign(campus.x);
      this.enter('school', { x: ROOMS.school.cx + campus.x - side * 1.4, z: ROOMS.school.cz + campus.z, yaw: side * Math.PI / 2 });
      return;
    }
    const b = BUILDINGS.find(x => x.id === id)!;
    this.transition(() => {
      if (id === 'sports') { this.ballHeld = false; this.ballSim.reset(BALL_SPAWN.x, BALL_SPAWN.z); }
      this.switchTo(this.locations.town);
      this.px = b.exitX; this.pz = b.exitZ; this.py = 0; this.vx = this.vz = this.vy = 0;
      this.facing = b.side ? b.door * Math.PI / 2 : b.door === 1 ? 0 : Math.PI;
      this.yaw = wrapA(this.facing + Math.PI);
      this.atmosphere.setRoom(0, 0, 0, 0, false);
      this.snapCamera();
      this.hud.toast('Kapıdan dışarı çıktın.');
      this.sounds.play('door');
      this.save();
    });
  }

  private switchTo(l: Location): void {
    if (l.id !== 'town' && l.id in DISTRICT_NAMES && !l.group.children.length) l.group.add(buildRoom(ROOMS[l.id]));
    if (l !== this.loc) this.loc.group.visible = false;
    l.group.visible = true;
    const town = this.locations.town;
    this.traffic.group.visible = l === town;
    this.bike.group.visible = l === town;
    this.loc = l;
    this.hud.setLocation(LOC_NAMES[l.id]);
  }

  private transition(action: () => void): void {
    this.transitionUntil = performance.now() + 420;
    this.hud.fade(true);
    setTimeout(() => { action(); this.hud.fade(false); }, 220);
  }

  /* ------------------------------ HUD ------------------------------ */

  private refreshHud(force: boolean): void {
    const h = Math.floor(this.minute / 60), m = Math.floor(this.minute % 60);
    this.hud.setClock(`${DAYS[this.day % 7]} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    this.hud.setDay(this.day + 1);
    this.hud.setGrade(gradeForStudy(this.study));
    this.progressUi.updateStars(this.progress.stars);
    this.schoolUi.updatePeriod(schoolPeriod(this.minute).label, this.onCampus());
    const { season, weather } = this.adventure.conditions;
    this.hud.setWeather(SEASONS[season].name + ' · ' + WEATHER_LABELS[weather]);
    this.hud.setStats(this.money, this.energy, this.hunger, this.happiness, this.study);
    let total = 0; this.cart.forEach(v => (total += v));
    this.hud.setCart(this.cart.size, total);
    this.hud.setBall(this.made, this.shots);
    this.hud.setQuests((['Anne', 'Baba'] as Giver[]).map(g => {
      const q = this.board.quests[g];
      return { giver: g, title: q.title, progress: `${q.progress}/${q.target}`, state: q.state };
    }));
    if (force) this.hud.setLocation(LOC_NAMES[this.loc.id]);
  }
}

