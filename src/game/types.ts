import type { BossDefinition } from '../config/bosses';
import type { RetroSettings } from '../config/retro';
import type { MercyKind } from './MuseumPass';

export type GamePhase =
  | 'title'
  | 'intro'
  | 'playing'
  | 'bossDying'
  | 'finalPreamble'
  | 'secretGreeting'
  | 'victory'
  | 'defeat';
export type PlayerWeapon = 'sword' | 'gun';

export interface InputState {
  moveX: number;
  moveZ: number;
  attackQueued: boolean;
  attackHeld: boolean;
  rollQueued: boolean;
  healQueued: boolean;
  restartQueued: boolean;
  weaponSwitchQueued: boolean;
  selectWeapon: PlayerWeapon | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerMaxStamina: number;
  healCharges: number;
  maxHealCharges: number;
  weapon: PlayerWeapon;
  gunAmmo: number;
  gunMaxAmmo: number;
  gunReloading: boolean;
  warning: string;
  eventBanner: string;
  introTitle: string;
  introBody: string;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2;
  bossTransitioning: boolean;
  recentBossDamage: number;
  recentBossDamageTimer: number;
  levelIndex: number;
  levelCount: number;
  levelNumeral: string;
  levelName: string;
  selectedBossId: BossDefinition['id'];
  sfxVolume: number;
  musicVolume: number;
  quality: number;
  retro: RetroSettings;
  playerName: string;
  visitorNo: number;
  runElapsedSec: number;
  totalDeaths: number;
  attempts: number;
  consecutiveDeaths: number;
  activeMercy: MercyKind | null;
  mercyStamps: string[];
  deathHeadline: string;
  deathPlacard: string;
  glamourActive: boolean;
  unlockedCount: number;
  allUnlockedOverride: boolean;
  secretsUnlocked: boolean;
  greetingPlaying: boolean;
  greetingProgress: number;
  greetingBlocked: boolean;
}
