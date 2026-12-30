import { Texture, type Scene } from '@babylonjs/core';
import { assetPath } from '../config/assets';
import type { PuppetOutfit } from '../config/bosses';
import type { PuppetPose } from './PuppetRig';
import anchors from './fighterAnchors.json';
import walkAnchors from './walkAnchors.json';

export const costumes = {
  knight: 'uninvited', gunner: 'uninvited', shaman: 'roma', tailor: 'dasha',
  heretic: 'troakar', street: 'anekim', matriarch: 'gognitog', esya: 'esya', nastasya: 'nastasya',
} as const satisfies Record<PuppetOutfit, keyof typeof anchors>;

// Same row ordering as the fitting room. Left, straight back, right.
const rearRows = { roma: 0, dasha: 1, troakar: 2, anekim: 3, gognitog: 4 } as const;

// Per-Scene shared texture cache so switching bosses or restarting fights NEVER re-fetches or re-decodes sheets!
const sheetCache = new WeakMap<Scene, Map<string, Texture>>();
const faceCache = new WeakMap<Scene, Map<string, Texture>>();

export function loadSheet(scene: Scene, name: string): Texture {
  let map = sheetCache.get(scene);
  if (!map) {
    map = new Map();
    sheetCache.set(scene, map);
  }
  const cached = map.get(name);
  if (cached) return cached;
  const tex = new Texture(assetPath('assets/fighters/' + name + '.webp'), scene,
    true, true, Texture.BILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  map.set(name, tex);
  return tex;
}

export function loadFaceTex(scene: Scene, path: string, staticFace = false): Texture {
  let map = faceCache.get(scene);
  if (!map) {
    map = new Map();
    faceCache.set(scene, map);
  }
  const key = `${path}|${staticFace ? 1 : 0}`;
  const cached = map.get(key);
  if (cached) return cached;
  const tex = new Texture(path, scene);
  tex.hasAlpha = true;
  tex.uScale = staticFace ? 1 : 0.25;
  tex.vScale = staticFace ? 1 : 0.25;
  map.set(key, tex);
  return tex;
}

export function selectCell(tex: Texture, index: number, grid: number, rows = grid): void {
  tex.uScale = 1 / grid;
  tex.vScale = 1 / rows;
  tex.uOffset = index % grid / grid;
  tex.vOffset = 1 - (Math.floor(index / grid) + 1) / rows;
}

// Row-major indices. The feet rest at y=310 in every 320px body cell.
export class FighterAtlas {
  private cycle = 0;
  private guard = 0;
  private direction = 1;
  private attack = 9;
  private back = false;
  frame = 1;
  mask = 1;
  fullWalk = false;
  get walkSheet(): boolean { return this.frame >= 16; }
  get depthWalk(): boolean { return this.frame >= 16 && this.frame < 24; }
  get rearWalk(): boolean { return this.frame >= 20 && this.frame < 24; }

  reset(): void {
    this.cycle = this.guard = 0;
    this.frame = this.mask = this.direction = 1;
    this.back = false;
    this.attack = 9;
  }

  face(x: number, z: number): void {
    const ax = Math.abs(x);
    const az = Math.abs(z);
    // Pick front/rear view by dominant axis so diagonal movement triggers depth-walk cycles cleanly.
    this.back = z > 0 && az >= ax * 1.15;
    if (az >= ax) {
      this.direction = z > 0 ? 3 : 0;
    } else if (az < ax * 0.35) {
      this.direction = 2;
    } else {
      this.direction = 1;
    }
  }
  block(): void { this.guard = 0.14; }
  strike(combo: number): void { this.attack = 9 + combo % 3; }

  update(dt: number, pose: PuppetPose, speed: number, hurt: boolean, down: boolean): void {
    this.guard = Math.max(0, this.guard - dt);
    if (pose !== 'walk') this.cycle = 0;
    if (down || pose === 'collapsed') this.frame = 15;
    else if (hurt || pose === 'hurt') this.frame = 13;
    else if (this.guard > 0 || pose === 'block') this.frame = 12;
    else if (pose === 'windup') this.frame = 8;
    else if (pose === 'attack') this.frame = this.attack;
    else if (pose === 'fire') this.frame = 11;
    else if (pose === 'cast') this.frame = 14;
    else if (pose === 'dash' || pose === 'roll') this.frame = 7;
    else if (pose === 'walk') {
      this.cycle = (this.cycle + dt * (6 + 4 * Math.min(1, speed))) % 4;
      const beat = Math.floor(this.cycle);
      // Four independent contact/passing poses per depth direction.
      if (this.direction === 0) this.frame = 16 + beat;
      else if (this.direction === 3) this.frame = 20 + beat;
      else if (this.fullWalk) this.frame = (this.direction === 1 ? 24 : 28) + beat;
      else this.frame = beat % 2 ? 5 : beat === 2 && speed > 0.78 ? 6 : 4;
    } else this.frame = this.direction;

    this.mask = this.depthWalk ? (this.rearWalk ? 4 : 0) : this.frame === 15 ? 8 : this.frame === 13 ? 7 :
      this.frame === 14 ? 5 : [7, 8, 12].includes(this.frame) ? 6 :
      this.frame < 4 ? (this.back ? 4 : this.frame) :
      this.frame < 7 ? 2 : 1;
  }

  selectRear(tex: Texture, outfit: PuppetOutfit, facing: number): boolean {
    const name = costumes[outfit];
    const walkingAway = this.rearWalk;
    const reversePunch = this.frame === 9 && name !== 'esya' && name !== 'nastasya';
    if (name === 'uninvited' || !(this.frame === 3 || walkingAway || reversePunch)) return false;
    const column = this.back && !reversePunch ? 1 : facing < 0 ? 0 : 2;
    if ((name === 'esya' || name === 'nastasya')) { selectCell(tex, column, 3, 1); return true; }
    tex.uScale = 1 / 3;
    tex.vScale = 1 / 5;
    tex.uOffset = column / 3;
    tex.vOffset = (4 - rearRows[name]) / 5;
    return true;
  }

  anchor(outfit: PuppetOutfit): number[] {
    return this.walkSheet ? walkAnchors[costumes[outfit]][this.frame - 16]
      : anchors[costumes[outfit]][this.frame];
  }
}
