import './style.css';
import { Game } from './game/Game';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;
const controlsRoot = document.getElementById('controls-root') as HTMLElement;
const overlayRoot = document.getElementById('overlay-root') as HTMLElement;

if (new URLSearchParams(location.search).has('trailer')) {
  void import('./trailer').then((m) => m.startTrailerMode(canvas, hudRoot, controlsRoot, overlayRoot));
} else {
  new Game(canvas, hudRoot, controlsRoot, overlayRoot);
}
