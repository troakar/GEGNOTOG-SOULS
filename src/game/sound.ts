/**
 * Minimal procedural Web Audio API sound effects.
 * Unlocks automatically on the first user gesture and never blocks gameplay.
 */
export class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private getReady(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainPeak: number, filterFreq: number): void {
    const ctx = this.getReady();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  slash(): void {
    this.noise(0.14, 0.12, 950);
    this.tone('triangle', 260, 110, 0.11, 0.08);
  }

  hit(): void {
    this.tone('sawtooth', 150, 52, 0.14, 0.14);
    this.noise(0.09, 0.14, 420);
  }

  roll(): void {
    this.noise(0.16, 0.07, 480);
    this.tone('sine', 160, 90, 0.12, 0.05);
  }

  heal(): void {
    this.tone('sine', 420, 660, 0.28, 0.08);
    this.tone('triangle', 540, 880, 0.32, 0.07, 0.08);
  }

  playerHurt(): void {
    this.tone('sawtooth', 135, 48, 0.22, 0.16);
    this.noise(0.15, 0.14, 300);
  }

  telegraph(): void {
    this.tone('sine', 300, 480, 0.22, 0.06);
  }

  tangerineThrow(): void {
    this.tone('triangle', 460, 200, 0.14, 0.08);
    this.noise(0.08, 0.06, 1200);
  }

  mayoSplash(): void {
    this.noise(0.18, 0.12, 520);
    this.tone('sine', 180, 70, 0.16, 0.09);
  }

  shockwave(): void {
    this.tone('sawtooth', 95, 34, 0.45, 0.18);
    this.noise(0.32, 0.15, 260);
  }

  beam(): void {
    this.tone('sawtooth', 220, 185, 0.65, 0.11);
    this.tone('square', 110, 92, 0.65, 0.06);
  }

  phase2(): void {
    this.tone('sawtooth', 110, 320, 0.75, 0.14);
    this.tone('triangle', 55, 160, 0.9, 0.14, 0.1);
    this.noise(0.65, 0.16, 380);
  }

  victory(): void {
    this.tone('triangle', 261.63, 261.63, 0.6, 0.1, 0);
    this.tone('triangle', 329.63, 329.63, 0.6, 0.1, 0.15);
    this.tone('triangle', 392.0, 392.0, 0.7, 0.11, 0.3);
    this.tone('triangle', 523.25, 523.25, 1.1, 0.12, 0.45);
  }

  defeat(): void {
    this.tone('sawtooth', 146.83, 130.81, 0.85, 0.1, 0);
    this.tone('sawtooth', 110.0, 82.41, 1.25, 0.11, 0.25);
  }

  bossDeath(): void {
    this.tone('sine', 115, 26, 0.95, 0.22, 0);
    this.tone('sawtooth', 170, 38, 0.72, 0.12, 0);
    this.noise(0.28, 0.16, 320);
    this.tone('triangle', 84, 28, 0.4, 0.18, 0.45);
    this.tone('triangle', 146.83, 146.83, 1.0, 0.06, 0.72);
    this.tone('triangle', 220.0, 220.0, 1.05, 0.055, 0.78);
    this.tone('triangle', 277.18, 277.18, 1.15, 0.05, 0.84);
  }
}
