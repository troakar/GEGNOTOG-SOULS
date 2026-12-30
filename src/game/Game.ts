import { Color3, Engine, Scene } from '@babylonjs/core';
import { AUDIO_CONFIG } from '../config/audio';
import { BOSS_ROSTER, type BossDefinition } from '../config/bosses';
import { BOSS_CONFIG, MACHINE_GUN_CONFIG, PLAYER_CONFIG } from '../config/entities';
import { initialQuality } from '../config/retro';
import { LEVELS, seeded } from '../config/levels';
import { SECRET_BOSS, SECRET_GREETING_PREVIEW, SECRET_LEVEL, SECRETS_MENU_UNLOCKED } from '../config/secretGelyaRoute';
import { Arena } from './Arena';
import { AssetOrchestrator } from './AssetOrchestrator';
import { AudioManager } from './AudioManager';
import { Boss } from './Boss';
import { Effects } from './Effects';
import { Input } from './Input';
import {
  MERCY_OPTIONS,
  PROGRESSION_ORDER,
  STAGE_INTROS,
  pickMuseumDeath,
  type MercyKind,
} from './MuseumPass';
import { Player } from './Player';
import { PS1Renderer } from './PS1Renderer';
import { SecretGreetingStage } from './SecretGreetingStage';
import { UI } from './UI';
import type { GamePhase } from './types';

export class Game {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly arena: Arena;
  private readonly assets = new AssetOrchestrator();
  private readonly effects: Effects;
  private readonly audio: AudioManager;
  private readonly ps1: PS1Renderer;
  private readonly input: Input;
  private readonly player: Player;
  private readonly boss: Boss;
  private readonly ui: UI;

  private phase: GamePhase = 'title';
  private levelIndex = SECRET_LEVEL ? Math.max(0, LEVELS.findIndex((l) => l.id === SECRET_LEVEL)) : 0;
  private arenaIndex = 0;
  private lastArena = -1;
  private seed = Number(new URLSearchParams(location.search).get('seed') ?? Date.now()) >>> 0;
  private quality = initialQuality();
  private introEnd = 0;
  private finalPreambleEnd = 0;
  private introTitle = '';
  private introBody = '';
  private selectedBoss: BossDefinition = SECRET_BOSS ? BOSS_ROSTER.find(b=>b.id===SECRET_BOSS)! : BOSS_ROSTER[0];
  private hitstopTimer = 0;

  private playerName = 'БЕЗЫМЯННЫЙ';
  private visitorNo = 482;
  private runElapsedSec = 0;
  private totalDeaths = 0;
  private attempts = 1;
  private consecutiveDeaths = 0;
  private activeMercy: MercyKind | null = null;
  private mercyStamps: string[] = [];
  private deathHeadline = 'ВЫ НЕ ПРОШЛИ ФЕЙСКОНТРОЛЬ';
  private deathPlacard = 'Посетитель №482, холст, турбослизь, 2026';
  private glamourTimer = 0;
  private unlockedCount = 1;
  private allUnlockedOverride = false;
  private secretsUnlocked = SECRETS_MENU_UNLOCKED || Boolean(SECRET_GREETING_PREVIEW);
  private manualLevelChosen = false;
  private greetingStage: SecretGreetingStage | null = null;
  private greetingTime = 0;
  private greetingExprTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    hudRoot: HTMLElement,
    controlsRoot: HTMLElement,
    overlayRoot: HTMLElement,
  ) {
    this.engine = new Engine(canvas, false, {
      preserveDrawingBuffer: false,
      stencil: false,
      antialias: false,
    });

    this.scene = new Scene(this.engine);
    this.audio = new AudioManager();
    this.arena = new Arena(this.scene);
    this.effects = new Effects(this.scene);
    this.player = new Player(this.scene, this.effects, this.audio);
    this.boss = new Boss(this.scene, this.effects, this.audio);
    this.boss.onGlamourHit = () => {
      this.glamourTimer = 3.2;
    };
    this.ps1 = new PS1Renderer(
      this.engine,
      this.arena.camera,
      canvas,
      this.arena.getRetroMaterials(),
    );

    this.ps1.onSlow = () => this.setQuality(Math.max(0,this.quality-1),false);
    this.input = new Input(canvas, controlsRoot, () => {
      this.audio.unlock();
      if (this.phase === 'title' && !this.audio.hasMusic()) {
        this.audio.playMusic('title');
      }
    });

    this.seed=(this.seed+1)>>>0;
    try {
      const saved = localStorage.getItem('gognitog_player_name');
      if (saved && saved.trim()) this.playerName = saved.trim().slice(0, 22);
      const unl = Number(localStorage.getItem('gognitog_unlocked_count'));
      if (Number.isFinite(unl) && unl >= 1) this.unlockedCount = Math.min(5, Math.floor(unl));
      this.allUnlockedOverride = localStorage.getItem('gognitog_unlock_all') === '1';
    } catch { /* ignore */ }
    this.visitorNo = 100 + (this.seed % 899);
    this.deathPlacard = `Посетитель №${this.visitorNo}, холст, турбослизь, 2026`;

    this.ui = new UI(hudRoot, overlayRoot, {
      onStart: () => {
        this.audio.unlock();
        this.audio.play('uiSelect');
        this.startFight();
      },
      onRestart: () => {
        this.audio.unlock();
        this.audio.play('uiSelect');
        this.startFight();
      },
      onNextLevel: () => {
        this.audio.unlock();
        this.audio.play('uiSelect');
        const curIdx = PROGRESSION_ORDER.indexOf(this.selectedBoss.id);
        if (curIdx < 0) return;
        const nextBossId = PROGRESSION_ORDER[Math.min(PROGRESSION_ORDER.length - 1, curIdx + 1)];
        const nextBoss = BOSS_ROSTER.find((b) => b.id === nextBossId);
        if (nextBoss) {
          this.selectedBoss = nextBoss;
          const matchingLvl = LEVELS.findIndex((l) => l.defaultBossId === nextBoss.id);
          if (matchingLvl >= 0) this.levelIndex = matchingLvl;
        }
        this.startFight();
      },
      onMenu: () => {
        this.audio.unlock();
        this.exitSecretGreeting();
        this.phase = 'title';
        this.input.setPlaying(false);
        this.applyLevelAndBoss();
        this.audio.playNextShuffled();
      },
      onSelectBoss: (bossId) => {
        this.audio.unlock();
        const found = BOSS_ROSTER.find((b) => b.id === bossId && (!b.secret || this.secretsUnlocked));
        if (found) {
          this.selectedBoss = found;
          this.assets.prefetchBoss(this.scene, found.id);
          this.manualLevelChosen = false;
          this.levelIndex = this.homeArenaForBoss(found.id);
          this.applyLevelAndBoss();
        }
      },
      onSelectLevel: (idx) => {
        const target = LEVELS[idx];
        if (!target || (target.secret && !this.secretsUnlocked)) return;
        this.audio.unlock();
        this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, idx));
        this.manualLevelChosen = true;
        // Location choice does NOT overwrite the selected boss!
        this.applyLevelAndBoss();
      },
      onSelectWeapon: (weapon) => {
        this.audio.unlock();
        this.player.setWeapon(weapon);
        this.input.setWeaponVisual(this.player.weapon);
      },
      onUiClick: () => {
        this.audio.unlock();
        this.audio.play('uiClick');
      },
      onSfxVolumeChange: (v) => {
        this.audio.unlock();
        this.audio.setSfxVolume(v);
      },
      onMusicVolumeChange: (v) => {
        this.audio.unlock();
        this.audio.setMusicVolume(v);
      },
      onShuffle: () => {
        this.audio.unlock();
        if (this.phase === 'secretGreeting') {
          this.audio.stopGreeting();
        }
        this.audio.playNextShuffled();
      },
      onQuality: q=>this.setQuality(q,true),
      onRetroChange: (patch) => {
        this.ps1.setSettings(patch);
      },
      onAcceptMercy: (kind) => {
        this.audio.unlock();
        this.audio.play('uiSelect');
        this.activeMercy = kind;
        const opt = MERCY_OPTIONS.find((m) => m.id === kind);
        if (opt && !this.mercyStamps.includes(opt.stamp)) {
          this.mercyStamps.push(opt.stamp);
        }
        this.consecutiveDeaths = 0;
        this.startFight();
      },
      onPlayerNameChange: (name) => {
        const clean = name.trim().slice(0, 22);
        this.playerName = clean || 'БЕЗЫМЯННЫЙ';
        try { localStorage.setItem('gognitog_player_name', this.playerName); } catch { /* ignore */ }
      },
      onToggleUnlockAll: () => {
        this.audio.unlock();
        this.audio.play('uiClick');
        this.allUnlockedOverride = !this.allUnlockedOverride;
        try { localStorage.setItem('gognitog_unlock_all', this.allUnlockedOverride ? '1' : '0'); } catch { /* ignore */ }
      },
      onToggleSecrets: () => {
        this.audio.unlock();
        this.audio.play('uiClick');
        this.secretsUnlocked = !this.secretsUnlocked;
        if (!this.secretsUnlocked && this.selectedBoss.secret) {
          this.selectedBoss = BOSS_ROSTER[0];
          this.manualLevelChosen = false;
          this.levelIndex = this.homeArenaForBoss(this.selectedBoss.id);
          this.applyLevelAndBoss();
        } else if (!this.secretsUnlocked && LEVELS[this.levelIndex]?.secret) {
          this.manualLevelChosen = false;
          this.levelIndex = this.homeArenaForBoss(this.selectedBoss.id);
          this.applyLevelAndBoss();
        }
      },
      onReplayGreeting: () => {
        this.audio.unlock();
        this.audio.replayGreeting();
      },
    });

    if (SECRET_GREETING_PREVIEW) {
      const invited = BOSS_ROSTER.find((b) => b.id === SECRET_GREETING_PREVIEW);
      if (invited) {
        this.selectedBoss = invited;
      }
      this.enterSecretGreeting(SECRET_GREETING_PREVIEW);
    } else if (SECRET_BOSS) {
      const invited = BOSS_ROSTER.find((b) => b.id === SECRET_BOSS);
      if (invited) {
        this.selectedBoss = invited;
        this.manualLevelChosen = false;
        this.levelIndex = this.homeArenaForBoss(invited.id);
        this.assets.prefetchBoss(this.scene, invited.id);
      }
      this.applyLevelAndBoss();
      this.startFight();
    } else {
      this.applyLevelAndBoss();
    }
    this.assets.startBackgroundPrefetch(this.scene);

    // Safari can report orientation changes before its visual viewport has settled.
    // Recalculate from the actual canvas layout, not from the Screen Orientation API.
    let resizeFrame = 0;
    const queueResize = () => {
      if (resizeFrame) return;
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        this.ps1.onResize();
      });
    };
    window.addEventListener('resize', queueResize);
    window.visualViewport?.addEventListener('resize', queueResize);
    window.addEventListener('orientationchange', () => {
      queueResize();
      window.setTimeout(queueResize, 250);
    });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(queueResize).observe(canvas);
    }

    this.engine.runRenderLoop(() => {
      const dt = Math.min(this.engine.getDeltaTime() / 1000, 0.05);
      this.ps1.update(Math.min(.25,this.engine.getDeltaTime()/1000));
      this.tick(dt);
      this.scene.render();
    });
  }

  private setQuality(q:number,save:boolean){
    if(save)try{localStorage.setItem('gognitog_quality',String(q));}catch{ /* private browsing */ }
    if(this.quality===q)return;
    this.quality=q;
    this.loadScenery();
  }

  private loadScenery(){
    const level=LEVELS[this.arenaIndex];
    this.arena.loadLevel(level,this.seed,this.quality);
    this.ps1.setAtmosphere(level.grade,this.quality);
  }

  private homeArenaForBoss(id: BossDefinition['id']): number {
    switch (id) {
      case 'li': return LEVELS.findIndex(l=>l.id==='li_punk_club');
      case 'gelya': return LEVELS.findIndex(l=>l.id==='onega_solar');
      case 'roma':
        return 0; // I · Квартира на Удельной
      case 'dasha':
        return 1; // II · Чистилище OZON
      case 'anekim':
        return 2; // III · Полуночный парк
      case 'troakar':
        return 3; // IV · Мёртвая материя
      case 'nastasya':
        return Math.max(0, LEVELS.findIndex(l => l.id === 'doom_dock'));
      case 'esya':
        return Math.max(0, LEVELS.findIndex(l => l.id === 'juicy_nightclub'));
      case 'gognitog': {
        // Random between non-secret arenas for Gognitog (excluding last repeated)
        const pool = LEVELS.map((_, i) => i).filter((i) => i !== this.lastArena && !LEVELS[i].secret);
        return pool[Math.floor(seeded((this.seed + Date.now()) >>> 0)() * pool.length)] ?? Math.max(0, LEVELS.findIndex((l) => l.id === 'net_nala_dendur'));
      }
    }
  }

  private applyLevelAndBoss(): void {
    this.arenaIndex = this.levelIndex;
    this.loadScenery();
    this.player.reset();
    this.boss.configureForLevel(LEVELS[this.levelIndex], this.selectedBoss);
  }

  private enterSecretGreeting(bossId: BossDefinition['id']): void {
    this.exitSecretGreeting();
    const desertIdx = Math.max(0, LEVELS.findIndex((l) => l.id === 'dead_matter_desert'));
    this.arenaIndex = desertIdx;
    this.loadScenery();
    this.arena.setGreetingMode(true);
    this.player.sprite.setVisible(false);

    const troakar = BOSS_ROSTER.find((b) => b.id === 'troakar') ?? BOSS_ROSTER[0];
    this.boss.configureForLevel(LEVELS[desertIdx], troakar);
    this.boss.pos.set(0, 0, 1.5);
    this.boss.sprite.setPosition(0, 1.5, 0);
    this.boss.sprite.setFacing(0, -1);
    this.boss.sprite.setPose('idle');
    this.boss.sprite.setAlpha(1);
    this.boss.sprite.setVisible(true);
    this.boss.sprite.setExpression('laugh');

    this.greetingStage = new SecretGreetingStage(this.scene);
    this.greetingTime = 0;
    this.greetingExprTimer = 0;
    this.phase = 'secretGreeting';
    this.input.setPlaying(false);

    const url = AUDIO_CONFIG.secretGreetings[bossId];
    if (url) {
      this.audio.playGreeting(url);
    }
  }

  private exitSecretGreeting(): void {
    if (this.greetingStage) {
      this.greetingStage.dispose();
      this.greetingStage = null;
    }
    this.audio.stopGreeting();
    this.arena.setGreetingMode(false);
    this.boss.sprite.setGreetingHeadTalk(false, 0);
    this.boss.sprite.setManualTilt(0);
    this.player.sprite.setVisible(true);
  }

  private startFight(): void {
    this.exitSecretGreeting();
    this.seed = (this.seed + 1) >>> 0;
    if (!this.manualLevelChosen) {
      this.levelIndex = this.homeArenaForBoss(this.selectedBoss.id);
    }
    this.arenaIndex = this.levelIndex;
    this.lastArena = this.arenaIndex;
    this.loadScenery();
    this.player.applyMercyBuff(this.activeMercy);
    this.player.reset();
    this.boss.configureForLevel(LEVELS[this.levelIndex],this.selectedBoss);
    if (this.activeMercy === 'tangerine') {
      this.boss.applyPhaseSkipMercy();
    }
    this.ui.resetTrails();
    this.hitstopTimer = 0;
    this.glamourTimer = 0;
    this.attempts = Math.max(1, this.totalDeaths + 1);
    const stageCard = STAGE_INTROS.find((s) => s.bossId === this.selectedBoss.id) ?? STAGE_INTROS[0];
    this.introTitle = this.selectedBoss.secret ? 'СЕКРЕТНАЯ ВСТРЕЧА — ' + LEVELS[this.levelIndex].name : stageCard.title;
    this.introBody = this.selectedBoss.secret ? this.selectedBoss.introQuote : `${stageCard.lines.join('\n')}\n\n${this.selectedBoss.name} — ${this.selectedBoss.introQuote}`;
    this.phase = 'intro';
    this.introEnd = performance.now() + 2800;
    this.input.setPlaying(false);
    this.input.setHealCharges(this.player.healCharges);
    this.input.setWeaponVisual(this.player.weapon);
    this.audio.play('roundStart');
    this.audio.playBossMusic(this.selectedBoss.id);
  }

  private tick(dt: number): void {
    const inp = this.input.consume();

    if (this.phase === 'title') {
      this.player.sprite.updateAnimation(dt, 0, 0);
      this.boss.sprite.updateAnimation(dt, 0, 0);
      this.arena.update(dt, this.player.pos, this.boss.pos, false);
      if (inp.restartQueued) {
        this.startFight();
      }
    } else if(this.phase==='intro'){
      this.player.sprite.updateAnimation(dt,0,0);
      this.boss.sprite.updateAnimation(dt,0,0);
      this.arena.update(dt,this.player.pos,this.boss.pos,false);
      if(performance.now()>=this.introEnd){
        this.phase='playing';
        this.input.setPlaying(true);
      }
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this.arena.update(dt * 0.25, this.player.pos, this.boss.pos, true);
      } else {
        this.runElapsedSec += dt;
        if (this.glamourTimer > 0) this.glamourTimer = Math.max(0, this.glamourTimer - dt);
        const shakeFn = (amt: number) => {
          this.arena.addShake(amt);
          if (amt >= 0.22) {
            this.ps1.addChroma(Math.min(0.048, amt * 0.068));
          }
        };
        this.player.update(dt, inp, this.boss.pos, shakeFn);
        this.boss.update(dt, this.player, shakeFn);
        this.input.setWeaponVisual(this.player.weapon);

        // Machine gun tracer bullet hits (collides with projectiles, yarn ball, and knocks back boss!)
        this.player.updateBullets(
          dt,
          this.boss.pos,
          !this.boss.isDead(),
          (dmg) => {
            if (this.boss.takeDamage(dmg, shakeFn, false, true)) {
              this.boss.applyKnockback(this.player.pos.x, this.player.pos.z, 2.8);
            }
          },
          (bx, bz) =>
            this.boss.hitLiOrc(bx,bz,.5,MACHINE_GUN_CONFIG.damage,shakeFn) ||
            this.boss.tryDeflectYarnBall(bx, bz, 0.5, this.player.pos.x, this.player.pos.z, false, shakeFn) ||
            this.boss.deflectProjectiles(bx, bz, 0.55, this.player.pos.x, this.player.pos.z, false, shakeFn),
        );

        // Greatsword melee hits (3-hit combo with heavy finisher, knockback, yarn deflection & projectile cleave!)
        if (this.player.isAttackActive() && !this.boss.isDead()) {
          const hitCenter = this.player.getAttackHitCenter();
          this.boss.tryDeflectYarnBall(
            hitCenter.x,
            hitCenter.z,
            PLAYER_CONFIG.attackRange * 0.55,
            this.player.pos.x,
            this.player.pos.z,
            true,
            shakeFn,
          );
          const deflected = this.boss.deflectProjectiles(
            hitCenter.x,
            hitCenter.z,
            PLAYER_CONFIG.attackRange * 0.55,
            this.player.pos.x,
            this.player.pos.z,
            true,
            shakeFn,
          );
          if (deflected) {
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.028);
            this.arena.addImpactKick(hitCenter.x - this.player.pos.x, hitCenter.z - this.player.pos.z, 0.32, 0.04);
            this.ps1.addChroma(0.018);
          }
          const dist = Math.hypot(hitCenter.x - this.boss.pos.x, hitCenter.z - this.boss.pos.z);
          if (this.boss.canHitLiOrc(hitCenter.x,hitCenter.z,PLAYER_CONFIG.attackRange*.55)) {
            const {damage}=this.player.consumeHitDamage();
            this.boss.hitLiOrc(hitCenter.x,hitCenter.z,PLAYER_CONFIG.attackRange*.55,damage,shakeFn);
          } else if (dist <= BOSS_CONFIG.radius + PLAYER_CONFIG.attackRange * 0.48) {
            const { damage, isHeavy } = this.player.consumeHitDamage();
            if (this.boss.takeDamage(damage, shakeFn, isHeavy)) {
              const kbDirX = this.boss.pos.x - this.player.pos.x;
              const kbDirZ = this.boss.pos.z - this.player.pos.z;
              this.boss.applyKnockback(this.player.pos.x, this.player.pos.z, isHeavy ? 9.5 : 5.2);
              this.arena.addImpactKick(kbDirX, kbDirZ, isHeavy ? 0.72 : 0.32, isHeavy ? 0.08 : 0.035);
              if (isHeavy) {
                this.ps1.addChroma(0.028);
                this.effects.spawnGroundShockwave(this.boss.pos.x, this.boss.pos.z, Color3.FromHexString('#ff9c3b'), 5.2, 0.34, false);
              }
              this.hitstopTimer = isHeavy
                ? PLAYER_CONFIG.attackHitstop * 1.75
                : PLAYER_CONFIG.attackHitstop;
            }
          }
        }

        if (this.boss.isDead()) {
          this.phase = 'bossDying';
          this.input.setPlaying(false);
          this.player.clearBullets();
          this.boss.startDeathSequence(shakeFn);
          this.audio.playBossDeath();
        } else if (this.player.isDead()) {
          this.phase = 'defeat';
          this.totalDeaths += 1;
          this.consecutiveDeaths += 1;
          const card = pickMuseumDeath(
            this.selectedBoss.id,
            LEVELS[this.arenaIndex].id,
            this.visitorNo,
            this.totalDeaths,
          );
          this.deathHeadline = card.headline;
          this.deathPlacard = card.placard;
          this.boss.sprite.setExpression('laugh');
          this.input.setPlaying(false);
          this.audio.play('defeat');
          this.arena.addShake(0.42);
        }

        this.arena.update(dt, this.player.pos, this.boss.pos, !this.boss.isDead());
      }
      this.input.setHealCharges(this.player.healCharges);
    } else if (this.phase === 'bossDying') {
      this.player.sprite.updateAnimation(dt, 0, 0);
      const done = this.boss.updateDeathSequence(dt, (amt) => this.arena.addShake(amt));
      this.arena.update(dt, this.player.pos, this.boss.pos, false);
      if (done) {
        this.consecutiveDeaths = 0;
        const idx = PROGRESSION_ORDER.indexOf(this.selectedBoss.id);
        if (idx >= 0 && idx + 2 > this.unlockedCount) {
          this.unlockedCount = Math.min(5, idx + 2);
          try { localStorage.setItem('gognitog_unlocked_count', String(this.unlockedCount)); } catch { /* ignore */ }
        }
        if (this.selectedBoss.id === 'gognitog') {
          this.phase = 'finalPreamble';
          this.finalPreambleEnd = performance.now() + 1700;
        } else if (this.selectedBoss.secret && AUDIO_CONFIG.secretGreetings[this.selectedBoss.id]) {
          this.enterSecretGreeting(this.selectedBoss.id);
        } else {
          this.phase = 'victory';
          this.audio.play('victory');
          this.arena.addShake(0.32);
        }
      }
    } else if (this.phase === 'secretGreeting') {
      this.greetingTime += dt;
      this.greetingExprTimer += dt;
      const talking = this.audio.isGreetingPlaying();
      const t = this.greetingTime;
      this.boss.sprite.setManualTilt(0);
      this.boss.sprite.setGreetingHeadTalk(talking, t);
      if (talking) {
        if (this.greetingExprTimer >= 2.0) {
          this.greetingExprTimer = 0;
          const exprs = ['laugh', 'smirk', 'victory', 'roar', 'neutral', 'smug'] as const;
          this.boss.sprite.setExpression(exprs[Math.floor(t / 2.0) % exprs.length]);
        }
      } else {
        this.boss.sprite.setExpression('victory');
      }
      this.boss.sprite.updateAnimation(dt, 0, 0, false);
      this.greetingStage?.update(dt, talking);
      this.arena.update(dt, this.player.pos, this.boss.pos, false);
    } else if (this.phase === 'finalPreamble') {
      this.player.sprite.updateAnimation(dt, 0, 0);
      this.arena.update(dt, this.player.pos, this.boss.pos, false);
      if (performance.now() >= this.finalPreambleEnd) {
        this.phase = 'victory';
        this.audio.play('victory');
        this.arena.addShake(0.32);
      }
    } else {
      if (this.phase === 'defeat') {
        // Player.update handles the death trigger before reading input.
        this.player.update(dt, inp, this.boss.pos, () => {});
      } else {
        this.player.sprite.updateAnimation(dt, 0, 0);
      }
      this.boss.sprite.updateAnimation(dt, 0, 0, this.boss.phase === 2 && Boolean(this.boss.def.jetHeadInP2));
      this.arena.update(dt, this.player.pos, this.boss.pos, false);
      if (inp.restartQueued) {
        this.startFight();
      }
    }

    this.effects.update(dt);

    const level = LEVELS[this.arenaIndex];
    this.ui.update(dt, {
      phase: this.phase,
      playerHp: this.player.hp,
      playerMaxHp: this.player.getMaxHp(),
      playerStamina: this.player.stamina,
      playerMaxStamina: PLAYER_CONFIG.maxStamina,
      healCharges: this.player.healCharges,
      maxHealCharges: this.player.getMaxHealCharges(),
      weapon: this.player.weapon,
      gunAmmo: this.player.gunAmmo,
      gunMaxAmmo: MACHINE_GUN_CONFIG.magSize,
      gunReloading: this.player.gunReloadTimer > 0,
      warning: this.phase==='playing'?this.boss.warning():'',
      eventBanner: this.phase==='playing'?this.boss.getEventBanner():'',
      introTitle: this.introTitle,
      introBody: this.introBody,
      bossName: this.boss.getDisplayName(),
      bossHp: this.boss.hp,
      bossMaxHp: this.boss.maxHp,
      bossPhase: this.boss.phase,
      bossTransitioning: this.boss.isTransitioning(),
      recentBossDamage: this.boss.recentDamage,
      recentBossDamageTimer: this.boss.recentDamageTimer,
      levelIndex: this.levelIndex,
      levelCount: LEVELS.length,
      levelNumeral: level.numeral,
      levelName: level.name,
      selectedBossId: this.selectedBoss.id,
      sfxVolume: this.audio.getSfxVolume(),
      musicVolume: this.audio.getMusicVolume(),
      quality: this.quality,
      retro: this.ps1.getSettings(),
      playerName: this.playerName,
      visitorNo: this.visitorNo,
      runElapsedSec: this.runElapsedSec,
      totalDeaths: this.totalDeaths,
      attempts: this.attempts,
      consecutiveDeaths: this.consecutiveDeaths,
      activeMercy: this.activeMercy,
      mercyStamps: [...this.mercyStamps],
      deathHeadline: this.deathHeadline,
      deathPlacard: this.deathPlacard,
      glamourActive: this.phase === 'playing' && this.glamourTimer > 0,
      unlockedCount: this.unlockedCount,
      allUnlockedOverride: this.allUnlockedOverride,
      secretsUnlocked: this.secretsUnlocked,
      greetingPlaying: this.audio.isGreetingPlaying(),
      greetingProgress: this.audio.getGreetingProgress(),
      greetingBlocked: this.audio.isGreetingBlocked(),
    });
  }
}
