import { ASSETS } from '../config/assets';
import type { InputState, PlayerWeapon } from './types';

/**
 * Unified PC (keyboard/mouse) and mobile multitouch input controller.
 * Supports hold-to-spray full-auto firing for the Heavy Machine Gun and
 * instant weapon switching between Sword and Machine Gun.
 */
export class Input {
  private readonly keys = new Set<string>();
  private readonly state: InputState = {
    moveX: 0,
    moveZ: 0,
    attackQueued: false,
    attackHeld: false,
    rollQueued: false,
    healQueued: false,
    restartQueued: false,
    weaponSwitchQueued: false,
    selectWeapon: null,
  };

  private mouseAttackHeld = false;
  private touchAttackHeld = false;

  private joyX = 0;
  private joyZ = 0;
  private joystickPointerId: number | null = null;
  private joystickOriginX = 0;
  private joystickOriginY = 0;
  private readonly joystickMaxRadius = 52;

  private readonly controlsRoot: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly onFirstGesture: () => void;

  private touchControlsEl!: HTMLElement;
  private joystickBaseEl!: HTMLElement;
  private joystickThumbEl!: HTMLElement;
  private healCountBadgeEl!: HTMLElement;
  private attackSymbolEl!: HTMLElement;
  private attackLabelEl!: HTMLElement;
  private touchToggleBtnEl!: HTMLButtonElement;
  private touchEnabled = false;
  private activePlaying = false;

  constructor(canvas: HTMLCanvasElement, controlsRoot: HTMLElement, onFirstGesture: () => void) {
    this.canvas = canvas;
    this.controlsRoot = controlsRoot;
    this.onFirstGesture = onFirstGesture;

    this.touchEnabled = this.detectTouch();
    this.buildMobileUI();
    this.bindKeyboardAndMouse();
    this.updateTouchVisibility();
  }

  private detectTouch(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  }

  private buildMobileUI(): void {
    this.controlsRoot.innerHTML = '';

    this.touchToggleBtnEl = document.createElement('button');
    this.touchToggleBtnEl.className = 'touch-toggle-btn';
    this.touchToggleBtnEl.type = 'button';
    this.touchToggleBtnEl.textContent = 'TOUCH';
    this.touchToggleBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onFirstGesture();
      this.touchEnabled = !this.touchEnabled;
      this.updateTouchVisibility();
    });
    this.controlsRoot.appendChild(this.touchToggleBtnEl);

    this.touchControlsEl = document.createElement('div');
    this.touchControlsEl.className = 'touch-controls';

    const joyZone = document.createElement('div');
    joyZone.className = 'joystick-zone';

    this.joystickBaseEl = document.createElement('div');
    this.joystickBaseEl.className = 'joystick-base';

    this.joystickThumbEl = document.createElement('div');
    this.joystickThumbEl.className = 'joystick-thumb';

    this.joystickBaseEl.appendChild(this.joystickThumbEl);
    joyZone.appendChild(this.joystickBaseEl);
    this.touchControlsEl.appendChild(joyZone);

    joyZone.addEventListener('pointerdown', (e) => {
      if (this.joystickPointerId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this.onFirstGesture();
      this.joystickPointerId = e.pointerId;
      joyZone.setPointerCapture(e.pointerId);
      const rect = this.joystickBaseEl.getBoundingClientRect();
      this.joystickOriginX = rect.left + rect.width * 0.5;
      this.joystickOriginY = rect.top + rect.height * 0.5;
      this.updateJoystickFromPointer(e.clientX, e.clientY);
      this.joystickBaseEl.classList.add('active');
    });

    const moveHandler = (e: PointerEvent) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      this.updateJoystickFromPointer(e.clientX, e.clientY);
    };
    const endHandler = (e: PointerEvent) => {
      if (e.pointerId !== this.joystickPointerId) return;
      e.preventDefault();
      this.joystickPointerId = null;
      this.joyX = 0;
      this.joyZ = 0;
      this.joystickThumbEl.style.transform = 'translate(-50%, -50%)';
      this.joystickBaseEl.classList.remove('active');
    };
    joyZone.addEventListener('pointermove', moveHandler);
    joyZone.addEventListener('pointerup', endHandler);
    joyZone.addEventListener('pointercancel', endHandler);

    const actions = document.createElement('div');
    actions.className = 'action-buttons';

    const wepBtn = this.makeActionButton('btn-wep', 'WEP', '⇄');
    const healBtn = this.makeActionButton('btn-heal', '', '');
    const rollBtn = this.makeActionButton('btn-roll', 'ROLL', '↺');
    const attackBtn = this.makeActionButton('btn-attack', 'ATK', '⚔');

    this.attackSymbolEl = attackBtn.querySelector('.action-symbol')!;
    this.attackLabelEl = attackBtn.querySelector('.action-label')!;

    const healIcon = document.createElement('img');
    healIcon.src = ASSETS.olivier.path;
    healIcon.alt = 'Heal';
    healIcon.draggable = false;
    healIcon.className = 'btn-heal-icon';
    healBtn.appendChild(healIcon);

    this.healCountBadgeEl = document.createElement('span');
    this.healCountBadgeEl.className = 'btn-heal-count';
    this.healCountBadgeEl.textContent = '5';
    healBtn.appendChild(this.healCountBadgeEl);

    const bindButton = (
      btn: HTMLButtonElement,
      onPress: () => void,
      onRelease?: () => void,
    ) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onFirstGesture();
        btn.classList.add('pressed');
        onPress();
      });
      const release = () => {
        btn.classList.remove('pressed');
        onRelease?.();
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    };

    bindButton(
      attackBtn,
      () => {
        this.state.attackQueued = true;
        this.touchAttackHeld = true;
      },
      () => {
        this.touchAttackHeld = false;
      },
    );
    bindButton(rollBtn, () => {
      this.state.rollQueued = true;
    });
    bindButton(healBtn, () => {
      this.state.healQueued = true;
    });
    bindButton(wepBtn, () => {
      this.state.weaponSwitchQueued = true;
    });

    actions.appendChild(wepBtn);
    actions.appendChild(healBtn);
    actions.appendChild(rollBtn);
    actions.appendChild(attackBtn);
    this.touchControlsEl.appendChild(actions);

    this.controlsRoot.appendChild(this.touchControlsEl);
  }

  private makeActionButton(className: string, label: string, symbol: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `action-btn ${className}`;
    if (symbol) {
      const sym = document.createElement('span');
      sym.className = 'action-symbol';
      sym.textContent = symbol;
      btn.appendChild(sym);
    }
    if (label) {
      const lbl = document.createElement('span');
      lbl.className = 'action-label';
      lbl.textContent = label;
      btn.appendChild(lbl);
    }
    return btn;
  }

  private updateJoystickFromPointer(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickOriginX;
    const dy = clientY - this.joystickOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.joystickMaxRadius);
    const nx = dist > 0.001 ? (dx / dist) * (clamped / this.joystickMaxRadius) : 0;
    const ny = dist > 0.001 ? (dy / dist) * (clamped / this.joystickMaxRadius) : 0;

    this.joyX = nx;
    this.joyZ = -ny;

    const px = nx * this.joystickMaxRadius;
    const py = ny * this.joystickMaxRadius;
    this.joystickThumbEl.style.transform = `translate(calc(-50% + ${px}px), calc(-50% + ${py}px))`;
  }

  private bindKeyboardAndMouse(): void {
    window.addEventListener('keydown', (e) => {
      this.onFirstGesture();
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.state.rollQueued = true;
        } else if (code === 'KeyJ' || code === 'KeyK') {
          this.state.attackQueued = true;
        } else if (code === 'KeyE' || code === 'KeyQ' || code === 'KeyH') {
          this.state.healQueued = true;
        } else if (code === 'Tab' || code === 'KeyF') {
          this.state.weaponSwitchQueued = true;
        } else if (code === 'Digit1') {
          this.state.selectWeapon = 'sword';
        } else if (code === 'Digit2') {
          this.state.selectWeapon = 'gun';
        } else if (code === 'KeyR' || code === 'Enter') {
          this.state.restartQueued = true;
        }
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseAttackHeld = false;
      this.touchAttackHeld = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0 && this.activePlaying) {
        this.onFirstGesture();
        this.state.attackQueued = true;
        this.mouseAttackHeld = true;
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) {
        this.mouseAttackHeld = false;
      }
    });
  }

  setPlaying(playing: boolean): void {
    this.activePlaying = playing;
    this.updateTouchVisibility();
    if (!playing) {
      this.joystickPointerId = null;
      this.joyX = 0;
      this.joyZ = 0;
      this.mouseAttackHeld = false;
      this.touchAttackHeld = false;
      this.joystickThumbEl.style.transform = 'translate(-50%, -50%)';
      this.joystickBaseEl.classList.remove('active');
    }
  }

  setHealCharges(charges: number): void {
    this.healCountBadgeEl.textContent = String(charges);
  }

  setWeaponVisual(weapon: PlayerWeapon): void {
    if (weapon === 'gun') {
      this.attackSymbolEl.textContent = '🔥';
      this.attackLabelEl.textContent = 'FIRE';
    } else {
      this.attackSymbolEl.textContent = '⚔';
      this.attackLabelEl.textContent = 'ATK';
    }
  }

  private updateTouchVisibility(): void {
    const show = this.touchEnabled && this.activePlaying;
    this.touchControlsEl.classList.toggle('visible', show);
    this.touchToggleBtnEl.classList.toggle('active', this.touchEnabled);
  }

  consume(): InputState {
    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz -= 1;

    let mx = kx + this.joyX;
    let mz = kz + this.joyZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const attackHeld =
      this.mouseAttackHeld ||
      this.touchAttackHeld ||
      this.keys.has('KeyJ') ||
      this.keys.has('KeyK');

    const out: InputState = {
      moveX: mx,
      moveZ: mz,
      attackQueued: this.state.attackQueued,
      attackHeld,
      rollQueued: this.state.rollQueued,
      healQueued: this.state.healQueued,
      restartQueued: this.state.restartQueued,
      weaponSwitchQueued: this.state.weaponSwitchQueued,
      selectWeapon: this.state.selectWeapon,
    };

    this.state.attackQueued = false;
    this.state.rollQueued = false;
    this.state.healQueued = false;
    this.state.restartQueued = false;
    this.state.weaponSwitchQueued = false;
    this.state.selectWeapon = null;
    return out;
  }
}
