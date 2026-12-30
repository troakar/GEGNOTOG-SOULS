import type { Scene } from '@babylonjs/core';
import { CREATURES } from '../config/assets';
import { BOSS_ROSTER, type BossDefinition } from '../config/bosses';
import { costumes, loadFaceTex, loadSheet } from './FighterAtlas';
import { PROGRESSION_ORDER } from './MuseumPass';

type IdleHandle = number;

function scheduleIdle(fn: () => void, delayMs = 260): IdleHandle {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  return window.setTimeout(() => {
    if (ric) ric(fn, { timeout: 500 });
    else fn();
  }, delayMs);
}

/**
 * Staged sprite & texture loading orchestrator:
 * - Tier 1 (instant): Hero + initial boss Roma load immediately on boot (< 260 KB).
 * - Tier 2 (on-demand): Selecting or starting a boss prefetches its body, walk, face & creature immediately.
 * - Tier 3 (background idle): Gently warms remaining fighter sheets one-by-one without blocking first paint or FPS.
 */
export class AssetOrchestrator {
  private readonly queue: Array<() => void> = [];
  private readonly queuedKeys = new Set<string>();
  private running = false;
  private timer: IdleHandle | null = null;

  private enqueue(key: string, task: () => void, front = false): void {
    if (this.queuedKeys.has(key)) return;
    this.queuedKeys.add(key);
    if (front) this.queue.unshift(task);
    else this.queue.push(task);
    this.pump();
  }

  private pump(): void {
    if (this.running || this.queue.length === 0) return;
    this.running = true;
    this.timer = scheduleIdle(() => {
      this.running = false;
      this.timer = null;
      const next = this.queue.shift();
      if (next) {
        try {
          next();
        } catch {
          // ignore network hiccups during background prefetch
        }
      }
      if (this.queue.length > 0) this.pump();
    }, 220);
  }

  /** Prefetch a specific boss's body, walk, face & creature sheets immediately at front of queue. */
  prefetchBoss(scene: Scene, bossId: BossDefinition['id']): void {
    const def = BOSS_ROSTER.find((b) => b.id === bossId);
    if (!def) return;
    const costume = costumes[def.body.outfit];
    this.enqueue(`body:${costume}`, () => { loadSheet(scene, costume); }, true);
    this.enqueue(`walk:${costume}`, () => { loadSheet(scene, `${costume}_walk`); }, true);
    this.enqueue(`face:${def.face}`, () => { loadFaceTex(scene, def.face, Boolean(def.staticFace)); }, true);
    if (def.id === 'esya' || def.id === 'nastasya') this.enqueue('sheet:' + def.id + '_rear', () => { loadSheet(scene, def.id + '_rear'); }, true);
    if (def.hasDante) {
      this.enqueue('img:dante', () => { const i = new Image(); i.src = CREATURES.dante; }, false);
      this.enqueue('img:dante_rag', () => { const i = new Image(); i.src = CREATURES.danteRagnarok; }, false);
    } else if (def.hasNyusya) {
      this.enqueue('img:nyusya', () => { const i = new Image(); i.src = CREATURES.nyusya; }, false);
    } else if (def.hasMadp1g) {
      this.enqueue('img:madp1g', () => { const i = new Image(); i.src = CREATURES.madp1g; }, true);
    } else if (def.hasMascot1c) {
      this.enqueue('img:1c', () => { const i = new Image(); i.src = CREATURES.mascot1c; }, false);
    }
  }

  /** Start polite background prefetching in progression order after the title screen is interactive. */
  startBackgroundPrefetch(scene: Scene): void {
    // 1. Hero walk & rear heads (needed right after entering first fight)
    this.enqueue('walk:uninvited', () => { loadSheet(scene, 'uninvited_walk'); });
    this.enqueue('walk:roma', () => { loadSheet(scene, 'roma_walk'); });
    this.enqueue('sheet:rear_heads', () => { loadSheet(scene, 'rear_heads'); });

    // 2. Remaining bosses in progression order
    for (const id of PROGRESSION_ORDER) {
      const def = BOSS_ROSTER.find((b) => b.id === id);
      if (!def) continue;
      const costume = costumes[def.body.outfit];
      this.enqueue(`body:${costume}`, () => { loadSheet(scene, costume); });
      this.enqueue(`face:${def.face}`, () => { loadFaceTex(scene, def.face, Boolean(def.staticFace)); });
      this.enqueue(`walk:${costume}`, () => { loadSheet(scene, `${costume}_walk`); });
    }
  }

  dispose(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.queue.length = 0;
    this.running = false;
  }
}
