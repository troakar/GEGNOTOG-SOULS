import { Texture, type Scene } from '@babylonjs/core';
import { assetPath } from '../config/assets';

/** Baked photographic sprites. No canvas paths or per-frame rasterization. */
export const ANEKIM_SPRITES = [
  'cup', 'espresso_splash', 'dash_arrow', 'brush', 'powder_orb',
  'mirror_slash_1', 'mirror_slash_2', 'mirror_slash_3', 'compact',
  'tarot_moon', 'tarot_sun', 'tarot_death',
] as const;
export type AnekimSprite = typeof ANEKIM_SPRITES[number];
export const TAROT_ART = ['tarot_moon', 'tarot_sun', 'tarot_death'] as const;
export const MIRROR_ART = ['mirror_slash_1', 'mirror_slash_2', 'mirror_slash_3'] as const;

export function loadAnekimSprite(scene: Scene, name: AnekimSprite): Texture {
  const tex = new Texture(assetPath(`assets/anekim/${name}.webp`), scene,
    true, true, Texture.BILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

// Retain the trailer and cinematic's existing call sites.
export const drawStarbucksCup = (scene: Scene): Texture => loadAnekimSprite(scene, 'cup');
export const drawMakeupBrush = (scene: Scene): Texture => loadAnekimSprite(scene, 'brush');
export const drawPowderOrb = (scene: Scene): Texture => loadAnekimSprite(scene, 'powder_orb');

export function glamourFrameUrl(): string {
  return assetPath('assets/anekim/glamour_frame.webp');
}
