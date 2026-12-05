import * as THREE from 'three';
import {
  LANES, LANE_X, PED_POLES, RACE, ROAD_TEXTS, SCHOOL_CROSSING_Z, SIGNS, SignKind, SignalId, TRACK_FENCES, TRAFFIC_POLES
} from '../world/layout';
import { pedestrianWalk, signalState } from '../core/trafficSim';
import { Batch, colorMat, texMat } from './materials';

type Face = 'N' | 'S' | 'E' | 'W';
const faceYaw: Record<Face, number> = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
const faceVec: Record<Face, [number, number]> = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function signTexture(kind: SignKind): THREE.CanvasTexture {
  return canvasTex(128, 128, c => {
    c.clearRect(0, 0, 128, 128);
    const person = (x: number, y: number, col: string) => {
      c.fillStyle = col; c.beginPath(); c.arc(x, y - 22, 7, 0, 7); c.fill();
      c.fillRect(x - 6, y - 14, 12, 20); c.fillRect(x - 12, y - 12, 7, 4); c.fillRect(x + 5, y - 12, 7, 4);
      c.fillRect(x - 6, y + 6, 5, 18); c.fillRect(x + 1, y + 6, 5, 18);
    };
    if (kind === 'speed30') {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill();
      c.strokeStyle = '#d6282d'; c.lineWidth = 12; c.beginPath(); c.arc(64, 64, 54, 0, 7); c.stroke();
      c.fillStyle = '#111'; c.font = 'bold 52px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('30', 64, 68);
    } else if (kind === 'school') {
      c.save(); c.translate(64, 64); c.rotate(Math.PI / 4);
      c.fillStyle = '#c8e21c'; c.fillRect(-46, -46, 92, 92); c.strokeStyle = '#222'; c.lineWidth = 5; c.strokeRect(-43, -43, 86, 86); c.restore();
      person(50, 70, '#222'); person(78, 74, '#222');
    } else if (kind === 'crossing') {
      c.fillStyle = '#1c5fb0'; c.fillRect(4, 4, 120, 120);
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(64, 14); c.lineTo(112, 108); c.lineTo(16, 108); c.closePath(); c.fill();
      person(64, 80, '#111');
    } else if (kind === 'stop') {
      c.fillStyle = '#c4161c'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; c.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); } c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 36px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DUR', 64, 66);
    } else {
      c.fillStyle = '#1c5fb0'; c.fillRect(4, 24, 120, 80);
      c.fillStyle = '#fff'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('BİSİKLET', 64, 50); c.fillText('PİSTİ', 64, 78);
    }
  });
}

function roadTextTexture(text: string): THREE.CanvasTexture {
  return canvasTex(256, 128, c => {
    c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, 256, 128);
    c.fillStyle = '#f3ecc0'; c.font = 'bold 84px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 66);
  });
}

export interface Roadside {
  /** Işık durumlarını saate göre günceller. */
  update(t: number): void;
}

export function buildRoadside(batch: Batch, group: THREE.Group): Roadside {
  const white = colorMat(0xf2eee4), pole = colorMat(0x3a424d), housing = colorMat(0x1d232b);

  /* --- Dur çizgileri (şeritlerin dur noktalarında) --- */
  for (const lane of LANES) {
    for (const st of lane.stops) {
      const wide = 5.2, th = 0.45;
      if (lane.axis === 'z') batch.box(lane.fixed, 0.06, st.s, wide, 0.02, th, white, { cast: false, receive: false });
      else batch.box(st.s, 0.06, lane.fixed, th, 0.02, wide, white, { cast: false, receive: false });
    }
  }

  /* --- Okul yaya geçidi (zebra) --- */
  for (let x = -5.5; x <= 5.51; x += 1.1) batch.box(x, 0.06, SCHOOL_CROSSING_Z, 0.58, 0.02, 2.4, white, { cast: false, receive: false });
  // Okul bölgesi: kaldırım kenarında sarı çizgiler
  for (const sx of [-1, 1]) batch.box(sx * 6.4, 0.06, SCHOOL_CROSSING_Z - 7, 0.18, 0.02, 14, colorMat(0xf0c43a), { cast: false, receive: false });

  /* --- Tabelalar --- */
  const signMeshes: THREE.Mesh[] = [];
  const texCache = new Map<SignKind, THREE.CanvasTexture>();
  for (const s of SIGNS) {
    batch.box(s.x, 0, s.z, 0.14, 2.8, 0.14, pole);
    let tex = texCache.get(s.kind);
    if (!tex) { tex = signTexture(s.kind); texCache.set(s.kind, tex); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }));
    const [fx, fz] = faceVec[s.face];
    m.position.set(s.x + fx * 0.1, 2.6, s.z + fz * 0.1);
    m.rotation.y = faceYaw[s.face];
    group.add(m); signMeshes.push(m);
  }

  /* --- Yol üstü yazılar --- */
  for (const r of ROAD_TEXTS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: roadTextTexture(r.text), transparent: true, depthWrite: false }));
    // Düz yatır; yazının üstü sürücünün gittiği yönün ilerisine baksın.
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = r.dir === 1 ? Math.PI : 0;
    m.position.set(r.x, 0.075, r.z);
    group.add(m);
  }

  /* --- Trafik ışıkları --- */
  const lampMats: Record<SignalId, { red: THREE.MeshStandardMaterial; yellow: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }> = {} as never;
  const mk = (c: number) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1, roughness: 0.4 });
  (['junctionNS', 'junctionEW', 'school'] as SignalId[]).forEach(id => { lampMats[id] = { red: mk(0xff2a2a), yellow: mk(0xffc21c), green: mk(0x2bdc6b) }; });
  const pedWalk = mk(0x2bdc6b), pedStop = mk(0xff2a2a);

  const addBox = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material): void => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; group.add(m);
  };
  for (const p of TRAFFIC_POLES) {
    batch.box(p.x, 0, p.z, 0.2, 4.6, 0.2, pole);
    const [fx, fz] = faceVec[p.face];
    const alongX = p.face === 'E' || p.face === 'W';
    const hw = alongX ? 0.42 : 0.56, hd = alongX ? 0.56 : 0.42;
    addBox(p.x + fx * 0.3, 3.7, p.z + fz * 0.3, hw, 1.4, hd, housing);
    const lm = lampMats[p.signal];
    [[lm.red, 4.15], [lm.yellow, 3.7], [lm.green, 3.25]].forEach(([mat, y]) => {
      addBox(p.x + fx * 0.52, y as number, p.z + fz * 0.52, alongX ? 0.06 : 0.3, 0.3, alongX ? 0.3 : 0.06, mat as THREE.Material);
    });
  }
  for (const p of PED_POLES) {
    batch.box(p.x, 0, p.z, 0.16, 3.0, 0.16, pole);
    const [fx] = faceVec[p.face];
    addBox(p.x + fx * 0.22, 2.7, p.z, 0.3, 0.8, 0.4, housing);
    addBox(p.x + fx * 0.4, 2.95, p.z, 0.06, 0.26, 0.26, pedStop);
    addBox(p.x + fx * 0.4, 2.55, p.z, 0.06, 0.26, 0.26, pedWalk);
  }

  /* --- Bisiklet yarış pisti --- */
  const dirt = texMat(0xb08a5a, 'noise', 2.5), o = RACE.outer, i = RACE.inner;
  const strip = (x1: number, x2: number, z1: number, z2: number) => batch.box((x1 + x2) / 2, 0, (z1 + z2) / 2, x2 - x1, 0.05, z2 - z1, dirt, { cast: false });
  strip(o.minX, o.maxX, o.minZ, i.minZ); strip(o.minX, o.maxX, i.maxZ, o.maxZ);
  strip(o.minX, i.minX, i.minZ, i.maxZ); strip(i.maxX, o.maxX, i.minZ, i.maxZ);
  // Başlangıç/bitiş çizgisi (damalı) ve sıra işaretleri
  const sx = RACE.waypoints[0].x;
  for (let k = 0; k < 8; k++) for (let j = 0; j < 2; j++) {
    batch.box(sx - 0.45 + j * 0.9, 0.06, i.maxZ + 0.5 + k * 1.0 - 0.0 - 1.0 + 0.0, 0.9, 0.02, 1.0, (k + j) % 2 ? colorMat(0x15181d) : white, { cast: false, receive: false });
  }
  for (const s of RACE.slots) batch.box(s.x, 0.06, s.z, 0.5, 0.02, 0.12, white, { cast: false, receive: false });
  // Kırmızı-beyaz çitler
  const red = colorMat(0xd9483b);
  for (const f of TRACK_FENCES) {
    const alongX = f.w > f.d, len = alongX ? f.w : f.d;
    const n = Math.max(1, Math.round(len / 2)), piece = len / n;
    for (let k = 0; k < n; k++) {
      const c = (alongX ? f.cx - len / 2 : f.cz - len / 2) + piece * (k + 0.5);
      if (alongX) batch.box(c, 0.2, f.cz, piece, 0.8, f.d, k % 2 ? white : red);
      else batch.box(f.cx, 0.2, c, f.w, 0.8, piece, k % 2 ? white : red);
    }
  }
  // Giriş kapısı (kemer): boşluğun iki yanında direkler, üstünde pano
  const gz = o.maxZ + 0.6, gx1 = RACE.gapX[0] - 0.5, gx2 = RACE.gapX[1] + 0.5;
  batch.box(gx1, 0, gz, 0.4, 5.4, 0.4, colorMat(0x2c3948)); batch.box(gx2, 0, gz, 0.4, 5.4, 0.4, colorMat(0x2c3948));
  batch.box((gx1 + gx2) / 2, 5.2, gz, gx2 - gx1 + 0.4, 0.5, 0.4, colorMat(0xe4a83e));
  const bannerTex = canvasTex(512, 128, c => { c.fillStyle = '#1b3550'; c.fillRect(0, 0, 512, 128); c.strokeStyle = '#f2c14e'; c.lineWidth = 8; c.strokeRect(4, 4, 504, 120); c.fillStyle = '#fff'; c.font = 'bold 54px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BİSİKLET YARIŞI', 256, 68); });
  // Yazı iki yönden de doğru okunsun: her yüze ayrı pano (ters yüz FrontSide)
  for (const [dz, ry] of [[0.25, 0], [-0.25, Math.PI]] as [number, number][]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.7), new THREE.MeshBasicMaterial({ map: bannerTex }));
    banner.position.set((gx1 + gx2) / 2, 4.3, gz + dz); banner.rotation.y = ry;
    group.add(banner);
  }

  void LANE_X; void signMeshes;
  const apply = (mats: { red: THREE.MeshStandardMaterial; yellow: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }, st: string) => {
    mats.red.emissiveIntensity = st === 'red' ? 2.6 : 0.1;
    mats.yellow.emissiveIntensity = st === 'yellow' ? 2.6 : 0.1;
    mats.green.emissiveIntensity = st === 'green' ? 2.6 : 0.1;
  };
  return {
    update(t: number) {
      (Object.keys(lampMats) as SignalId[]).forEach(id => apply(lampMats[id], signalState(id, t)));
      const walk = pedestrianWalk(t);
      pedWalk.emissiveIntensity = walk ? 2.6 : 0.1; pedStop.emissiveIntensity = walk ? 0.1 : 2.6;
    }
  };
}
