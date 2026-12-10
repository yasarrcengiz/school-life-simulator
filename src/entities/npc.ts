import * as THREE from 'three';
import { Character } from './character';
import type { LocationId, NpcDef } from '../world/layout';

function labelSprite(text: string, sub: string): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = 320; cv.height = 96;
  const c = cv.getContext('2d')!;
  c.fillStyle = 'rgba(14,24,39,.82)';
  c.beginPath(); c.roundRect(4, 8, 312, 80, 18); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#fff'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 160, sub ? 40 : 48);
  if (sub) { c.fillStyle = '#ffd36a'; c.font = '22px Arial'; c.fillText(sub, 160, 68); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(2.6, 0.78, 1);
  return sp;
}

export const NPC_RADIUS = 0.45;

/** Dünya içindeki NPC: oturur, durur veya yürür; konuşurken oyuncuya döner. */
export class Npc {
  readonly character: Character;
  readonly group = new THREE.Group();
  /** Dünya koordinatı. */
  x = 0; z = 0; yaw = 0;
  loc: LocationId;
  private mode: NpcDef['mode'];
  private facing = 0;
  talking = false;
  private pathIdx = 0; private dirSign = 1; private pause = 0;
  private label: THREE.Sprite;
  private speed = 0;
  private path?: [number, number][];

  constructor(readonly def: NpcDef, origin: { x: number; z: number }, parent: THREE.Object3D) {
    this.character = new Character({
      name: def.name, gender: def.look.gender, shirt: def.look.shirt, pants: def.look.pants, hair: def.look.hair, skin: def.look.skin,
      style: def.look.style, accessory: def.look.accessory, hairStyle: def.look.gender === 'girl' ? 'long' : 'short'
    });
    this.group.add(this.character.group);
    this.loc = def.loc;
    this.mode = def.mode;
    this.label = labelSprite(def.name, def.role.toLocaleLowerCase('tr-TR') === def.name.toLocaleLowerCase('tr-TR') ? '' : def.role);
    this.label.position.y = 3.0; this.label.visible = false;
    this.group.add(this.label);
    this.place(def, origin, parent);
  }

  place(spot: Pick<NpcDef, 'loc' | 'x' | 'z' | 'path'> & Partial<Pick<NpcDef, 'mode' | 'seatTop' | 'facing'>>,
    origin: { x: number; z: number }, parent: THREE.Object3D): void {
    this.loc = spot.loc;
    this.mode = spot.mode ?? (spot.path ? 'walk' : 'stand');
    this.facing = spot.facing ?? this.def.facing;
    this.x = origin.x + spot.x;
    this.z = origin.z + spot.z;
    this.yaw = this.facing;
    this.path = spot.path?.map(([x, z]) => [origin.x + x, origin.z + z]);
    this.pathIdx = 0; this.dirSign = 1; this.pause = 0; this.speed = 0;
    this.label.visible = false;
    this.group.position.set(this.x, this.mode === 'sit' ? (spot.seatTop ?? 0.5) - 0.8 : 0, this.z);
    this.group.rotation.y = this.yaw;
    if (this.group.parent !== parent) parent.add(this.group);
  }

  get blocking(): boolean { return this.mode !== 'sit'; }

  update(dt: number, player: { x: number; z: number } | null): void {
    const dxp = player ? player.x - this.x : 0, dzp = player ? player.z - this.z : 0;
    const dp = player ? Math.hypot(dxp, dzp) : Infinity;
    this.label.visible = dp < 9;
    let moving = false;
    if (this.mode === 'walk' && this.path && !this.talking) {
      if (this.pause > 0) this.pause -= dt;
      else {
        const target = this.path[this.pathIdx];
        const dx = target[0] - this.x, dz = target[1] - this.z, d = Math.hypot(dx, dz);
        if (d < 0.2) {
          if (this.pathIdx === this.path.length - 1) this.dirSign = -1;
          if (this.pathIdx === 0) this.dirSign = 1;
          this.pathIdx = Math.min(this.path.length - 1, Math.max(0, this.pathIdx + this.dirSign));
          this.pause = 1.5;
        } else {
          const sp = this.def.speed ?? 1.6;
          this.x += (dx / d) * sp * dt; this.z += (dz / d) * sp * dt;
          this.setYaw(Math.atan2(dx, dz), dt, 8);
          moving = true; this.speed = sp;
        }
      }
    }
    if (!moving) {
      this.speed = 0;
      // Konuşurken veya yakında ise oyuncuya dön; uzaktaysa ilk yönüne dön.
      if (this.talking || dp < 3.2) this.setYaw(Math.atan2(dxp, dzp), dt, 6);
      else if (this.mode !== 'walk') this.setYaw(this.facing, dt, 3);
    }
    this.group.position.x = this.x; this.group.position.z = this.z;
    this.group.rotation.y = this.yaw;
    this.character.update(dt, { speed: this.speed, running: false, grounded: true, vy: 0, riding: false, seated: this.mode === 'sit' });
  }

  private setYaw(target: number, dt: number, rate: number): void {
    const d = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    this.yaw += d * Math.min(1, rate * dt);
  }
}
