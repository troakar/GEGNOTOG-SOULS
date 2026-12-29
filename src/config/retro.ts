/**
 * Lightweight PS1/PSP retro rendering defaults.
 * Balanced for crisp, readable character faces while preserving retro texture.
 */
export const RETRO_DEFAULTS = {
  enabled: false,
  vertexJitter: true,
  adaptiveResolution: true,

  // Target internal vertical resolution in pixels when retro mode is active
  targetHeight: 420,
  minHeight: 240,

  // Softened dithering & color quantization so faces stay clear and readable
  colorLevels: 36,
  ditherStrength: 0.016,

  // Virtual clip-space grid for optional vertex snapping/jitter
  jitterGridX: 224,
  jitterGridY: 140,
} as const;

export interface RetroSettings {
  enabled: boolean;
  vertexJitter: boolean;
  adaptiveResolution: boolean;
}

export const QUALITY_NAMES = ['POTATO — Без наличных','BALANCED — На донатах','ULTRA — Одобрено Озон Банком'];
export function initialQuality(){
  try {
    const saved=localStorage.getItem('gognitog_quality');
    if(saved && /^[012]$/.test(saved))return Number(saved);
  } catch { /* private browsing */ }
  return navigator.hardwareConcurrency <= 4 ? 0 : 1;
}
