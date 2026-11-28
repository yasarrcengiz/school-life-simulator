import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seededRandom } from '../world/layout';

export type Pattern = 'noise' | 'bricks' | 'planks' | 'tiles' | 'asphalt' | 'plaster' | 'stone' | 'court';

function shade(hex: number, k: number): [number, number, number] {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return [c(r), c(g), c(b)];
}

/** 16x16 piksel dokusu üretir (voxel görünümü için NearestFilter). */
function makeTexture(base: number, pattern: Pattern, seed: number): THREE.CanvasTexture {
  const S = 16;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const rnd = seededRandom(seed);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let k = 1 + (rnd() - 0.5) * 0.14;
      switch (pattern) {
        case 'bricks': {
          const row = Math.floor(y / 4), off = row % 2 ? 4 : 0;
          if (y % 4 === 0 || (x + off) % 8 === 0) k = 1.18 + (rnd() - 0.5) * 0.05; // harç
          else k *= 0.96 + ((row * 7 + Math.floor((x + off) / 8)) % 3) * 0.03;
          break;
        }
        case 'planks': {
          if (y % 4 === 0) k *= 0.82;
          k *= 0.95 + (Math.floor(y / 4) % 2) * 0.07;
          if ((x + Math.floor(y / 4) * 5) % 11 === 0) k *= 0.9;
          break;
        }
        case 'tiles':
          if (x % 8 === 0 || y % 8 === 0) k *= 0.82; else if ((x + y) % 7 === 0) k *= 1.04;
          break;
        case 'court':
          k = 1 + (rnd() - 0.5) * 0.06; if (y % 8 === 0) k *= 0.9;
          break;
        case 'asphalt':
          k = 1 + (rnd() - 0.5) * 0.18; if (rnd() > 0.96) k *= 1.35;
          break;
        case 'stone':
          if (x % 8 === 0 || y % 8 === 0) k *= 0.85; else k *= 0.96 + rnd() * 0.08;
          break;
        case 'plaster':
          k = 1 + (rnd() - 0.5) * 0.07; break;
        default: break;
      }
      const [r, g, b] = shade(base, k);
      const i = (y * S + x) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Doku kareleme yoğunluğu: tek doku kaç dünya birimini kaplar. */
const TILE_KEY = 'tile';
const cache = new Map<string, THREE.MeshStandardMaterial>();

export function texMat(base: number, pattern: Pattern, tile = 2, rough = 0.95, seed = 7): THREE.MeshStandardMaterial {
  const key = `${base}|${pattern}|${tile}|${rough}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: makeTexture(base, pattern, seed + base), roughness: rough, metalness: 0 });
    m.userData[TILE_KEY] = tile;
    cache.set(key, m);
  }
  return m;
}

export function colorMat(hex: number, rough = 0.85, emissive = 0): THREE.MeshStandardMaterial {
  const key = `c|${hex}|${rough}|${emissive}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0 });
    if (emissive) { m.emissive = new THREE.Color(hex); m.emissiveIntensity = emissive; }
    m.userData[TILE_KEY] = 0;
    cache.set(key, m);
  }
  return m;
}

export function glassMat(): THREE.MeshStandardMaterial {
  const key = 'glass';
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: 0x8ed7ed, roughness: 0.2, metalness: 0.2, emissive: 0x1d3b4a, emissiveIntensity: 0.25 });
    m.userData[TILE_KEY] = 0;
    cache.set(key, m);
  }
  return m;
}

const geoCache = new Map<string, THREE.BoxGeometry>();

/** UV'leri dünya ölçüsüne göre ölçeklenmiş kutu: büyük yüzeylerde doku esnemez. */
export function tiledBox(w: number, h: number, d: number, tile: number): THREE.BoxGeometry {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${tile}`;
  let g = geoCache.get(key);
  if (g) return g;
  g = new THREE.BoxGeometry(w, h, d);
  if (tile > 0) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
      }
    }
  }
  geoCache.set(key, g);
  return g;
}

export interface BoxOpts { cast?: boolean; receive?: boolean }

/** Taban y0'dan başlayan, merkezi (x,z) olan kutu mesh'i ekler. */
export function addBox(
  parent: THREE.Object3D, x: number, y0: number, z: number, w: number, h: number, d: number,
  mat: THREE.MeshStandardMaterial, opts: BoxOpts = {}
): THREE.Mesh {
  const tile = (mat.userData[TILE_KEY] as number) ?? 0;
  const mesh = new THREE.Mesh(tiledBox(w, h, d, tile), mat);
  mesh.position.set(x, y0 + h / 2, z);
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  parent.add(mesh);
  return mesh;
}

/**
 * Statik sahne parçalarını malzeme başına tek mesh'te birleştirir.
 * Yüzlerce kutu = birkaç çizim çağrısı (özellikle mobilde önemli).
 */
export class Batch {
  private groups = new Map<string, { mat: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }>();

  box(x: number, y0: number, z: number, w: number, h: number, d: number,
      mat: THREE.MeshStandardMaterial, opts: BoxOpts = {}): void {
    const cast = opts.cast ?? true, receive = opts.receive ?? true;
    const key = `${mat.uuid}|${cast}|${receive}`;
    let g = this.groups.get(key);
    if (!g) { g = { mat, cast, receive, geos: [] }; this.groups.set(key, g); }
    const tile = (mat.userData[TILE_KEY] as number) ?? 0;
    const geo = tiledBox(w, h, d, tile).clone();
    geo.translate(x, y0 + h / 2, z);
    g.geos.push(geo);
  }

  /** Birleştirilmiş mesh'leri parent'a ekler. */
  build(parent: THREE.Object3D): void {
    for (const g of this.groups.values()) {
      const merged = mergeGeometries(g.geos, false);
      g.geos.forEach(x => x.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, g.mat);
      mesh.castShadow = g.cast;
      mesh.receiveShadow = g.receive;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.groups.clear();
  }
}
