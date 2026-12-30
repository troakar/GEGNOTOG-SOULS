import { assetPath } from '../config/assets';
import { SPRITE_MANIFEST } from '../config/spriteManifest';

const CONCURRENCY = 12;
const PER_IMAGE_TIMEOUT_MS = 15000;

declare global {
  interface Window {
    __PRELOADED_SPRITES__?: HTMLImageElement[];
  }
}

function loadOne(relPath: string, cache: HTMLImageElement[]): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, PER_IMAGE_TIMEOUT_MS);

    img.onload = () => {
      cache.push(img);
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = assetPath(relPath);
  });
}

export async function preloadAllSprites(
  onProgress: (loaded: number, total: number, current: string) => void,
): Promise<void> {
  const list = SPRITE_MANIFEST;
  const total = list.length;
  if (total === 0) {
    onProgress(0, 0, '');
    return;
  }

  const cache: HTMLImageElement[] = [];
  window.__PRELOADED_SPRITES__ = cache;

  let loaded = 0;
  let nextIndex = 0;

  onProgress(0, total, list[0] ?? '');

  const worker = async () => {
    while (nextIndex < total) {
      const idx = nextIndex++;
      const path = list[idx];
      await loadOne(path, cache);
      loaded++;
      onProgress(loaded, total, path);
    }
  };

  const workers = Array.from({ length: Math.min(CONCURRENCY, total) }, () => worker());
  await Promise.all(workers);
}
