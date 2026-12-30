import './style.css';
import { Game } from './game/Game';
import { preloadAllSprites } from './game/preloadSprites';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;
const controlsRoot = document.getElementById('controls-root') as HTMLElement;
const overlayRoot = document.getElementById('overlay-root') as HTMLElement;

const params = new URLSearchParams(location.search);
if (params.has('trailer')) {
  void import('./trailer').then((m) => m.startTrailerMode(canvas, hudRoot, controlsRoot, overlayRoot));
} else if (params.has('cinematic')) {
  void import('./cinematic').then((m) => m.startMorphCinematic(canvas, hudRoot, controlsRoot, overlayRoot));
} else {
  const loader = document.createElement('div');
  loader.id = 'boot-loader';
  loader.innerHTML = `
    <div class="boot-card">
      <div class="boot-title">GOGNITOG</div>
      <div class="boot-sub" id="boot-status">Загрузка спрайтов…</div>
      <div class="boot-bar">
        <div class="boot-bar-fill" id="boot-fill"></div>
      </div>
      <div class="boot-count" id="boot-count">0 / 0</div>
    </div>
  `;
  document.body.appendChild(loader);

  const fillEl = loader.querySelector('#boot-fill') as HTMLElement;
  const countEl = loader.querySelector('#boot-count') as HTMLElement;

  void preloadAllSprites((loaded, total) => {
    const pct = total > 0 ? Math.round((loaded / total) * 100) : 100;
    fillEl.style.width = `${pct}%`;
    countEl.textContent = `${loaded} / ${total} (${pct}%)`;
  }).then(() => {
    new Game(canvas, hudRoot, controlsRoot, overlayRoot);
    loader.classList.add('done');
    window.setTimeout(() => loader.remove(), 320);
  });
}
