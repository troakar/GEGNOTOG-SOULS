import { assetPath } from './assets';

export type SfxEvent =
  | 'lightHit'
  | 'heavyHit'
  | 'miss'
  | 'block'
  | 'roll'
  | 'playerHurt'
  | 'magicAttack'
  | 'beam'
  | 'tangerineShot'
  | 'gunshot'
  | 'shockwave'
  | 'phase2'
  | 'roundStart'
  | 'victory'
  | 'defeat'
  | 'heal'
  | 'uiClick'
  | 'uiSelect';

export interface SfxEntryConfig {
  files: string[];
  volume: number;
  pitchMin: number;
  pitchMax: number;
  volJitter: number;
  cooldownMs: number;
}

export type MusicKey = 'title' | 'battle' | 'phase2';
export type VoiceCue = 'attack' | 'hurt' | 'phase2' | 'victory' | 'defeat';

export const AUDIO_CONFIG = {
  maxConcurrentSfx: 8,
  defaultSfxVolume: 0.8,
  defaultMusicVolume: 0.72,

  sfx: {
    lightHit: {
      files: [
        assetPath('assets/audio/sfx/punch_hit_1.mp3'),
        assetPath('assets/audio/sfx/punch_hit_2.mp3'),
        assetPath('assets/audio/sfx/punch_hit_3.mp3'),
      ],
      volume: 0.86,
      pitchMin: 0.94,
      pitchMax: 1.12,
      volJitter: 0.08,
      cooldownMs: 40,
    },
    heavyHit: {
      files: [
        assetPath('assets/audio/sfx/punch_hit_1.mp3'),
        assetPath('assets/audio/sfx/punch_hit_2.mp3'),
        assetPath('assets/audio/sfx/punch_hit_3.mp3'),
      ],
      volume: 0.96,
      pitchMin: 0.82,
      pitchMax: 0.96,
      volJitter: 0.06,
      cooldownMs: 60,
    },
    miss: {
      files: [assetPath('assets/audio/sfx/miss_1.mp3'), assetPath('assets/audio/sfx/miss_2.mp3')],
      volume: 0.48,
      pitchMin: 1.25,
      pitchMax: 1.55,
      volJitter: 0.08,
      cooldownMs: 70,
    },
    block: {
      files: [assetPath('assets/audio/sfx/block_1.mp3'), assetPath('assets/audio/sfx/block_2.mp3')],
      volume: 0.7,
      pitchMin: 0.96,
      pitchMax: 1.16,
      volJitter: 0.08,
      cooldownMs: 80,
    },
    roll: {
      files: [assetPath('assets/audio/sfx/roll_1.mp3'), assetPath('assets/audio/sfx/roll_2.mp3')],
      volume: 0.55,
      pitchMin: 0.85,
      pitchMax: 1.08,
      volJitter: 0.08,
      cooldownMs: 90,
    },
    playerHurt: {
      files: [assetPath('assets/audio/sfx/player_hurt_1.mp3'), assetPath('assets/audio/sfx/player_hurt_2.mp3')],
      volume: 0.8,
      pitchMin: 0.9,
      pitchMax: 1.08,
      volJitter: 0.06,
      cooldownMs: 120,
    },
    magicAttack: {
      files: [assetPath('assets/audio/sfx/magic_cast_1.mp3')],
      volume: 0.62,
      pitchMin: 0.9,
      pitchMax: 1.12,
      volJitter: 0.08,
      cooldownMs: 110,
    },
    beam: {
      files: [assetPath('assets/audio/sfx/magic_beam.mp3')],
      volume: 0.72,
      pitchMin: 0.95,
      pitchMax: 1.05,
      volJitter: 0.04,
      cooldownMs: 250,
    },
    tangerineShot: {
      files: [
        assetPath('assets/audio/sfx/tangerine_shot_1.mp3'),
        assetPath('assets/audio/sfx/tangerine_shot_2.mp3'),
      ],
      volume: 0.62,
      pitchMin: 0.94,
      pitchMax: 1.22,
      volJitter: 0.08,
      cooldownMs: 70,
    },
    gunshot: {
      files: [assetPath('assets/audio/sfx/gunshot_1.mp3'), assetPath('assets/audio/sfx/gunshot_2.mp3')],
      volume: 0.56,
      pitchMin: 0.86,
      pitchMax: 1.2,
      volJitter: 0.1,
      cooldownMs: 45,
    },
    shockwave: {
      files: [assetPath('assets/audio/sfx/shockwave.mp3')],
      volume: 0.82,
      pitchMin: 0.9,
      pitchMax: 1.05,
      volJitter: 0.05,
      cooldownMs: 150,
    },
    phase2: {
      files: [assetPath('assets/audio/sfx/phase2.mp3')],
      volume: 0.9,
      pitchMin: 0.85,
      pitchMax: 0.96,
      volJitter: 0.03,
      cooldownMs: 400,
    },
    roundStart: {
      files: [assetPath('assets/audio/sfx/round_start.mp3')],
      volume: 0.78,
      pitchMin: 0.95,
      pitchMax: 1.02,
      volJitter: 0.02,
      cooldownMs: 300,
    },
    victory: {
      files: [assetPath('assets/audio/sfx/victory.mp3')],
      volume: 0.8,
      pitchMin: 0.98,
      pitchMax: 1.02,
      volJitter: 0.02,
      cooldownMs: 300,
    },
    defeat: {
      files: [assetPath('assets/audio/sfx/defeat.mp3')],
      volume: 0.82,
      pitchMin: 0.78,
      pitchMax: 0.86,
      volJitter: 0.02,
      cooldownMs: 300,
    },
    heal: {
      files: [assetPath('assets/audio/sfx/heal.mp3')],
      volume: 0.72,
      pitchMin: 0.96,
      pitchMax: 1.08,
      volJitter: 0.04,
      cooldownMs: 200,
    },
    uiClick: {
      files: [assetPath('assets/audio/sfx/ui_click.mp3')],
      volume: 0.55,
      pitchMin: 0.95,
      pitchMax: 1.08,
      volJitter: 0.05,
      cooldownMs: 40,
    },
    uiSelect: {
      files: [assetPath('assets/audio/sfx/ui_select.mp3')],
      volume: 0.6,
      pitchMin: 0.95,
      pitchMax: 1.08,
      volJitter: 0.05,
      cooldownMs: 40,
    },
  } satisfies Record<SfxEvent, SfxEntryConfig>,

  // User-uploaded tracks pre-mastered offline (-6dB bass / +6.5dB crunch EQ, mono 22050 Hz 32k)
  music: {
    title: assetPath('assets/audio/music/title.mp3'),
    battle: assetPath('assets/audio/music/battle.mp3'),
    phase2: assetPath('assets/audio/music/deathbyromy.mp3'),
  } as Partial<Record<MusicKey, string>>,

  // Full shuffle playlist (non-repeating Fisher-Yates bag)
  musicPlaylist: [
    assetPath('assets/audio/music/battle.mp3'),
    assetPath('assets/audio/music/title.mp3'),
    assetPath('assets/audio/music/track_1.mp3'),
    assetPath('assets/audio/music/track_2.mp3'),
    assetPath('assets/audio/music/track_3.mp3'),
    assetPath('assets/audio/music/track_4.mp3'),
    assetPath('assets/audio/music/track_5.mp3'),
    assetPath('assets/audio/music/track_6.mp3'),
    assetPath('assets/audio/music/deathbyromy.mp3'),
  ],

  // Signature boss themes (DeathByRomy for ROMA; Esya track_6 -> battle; LI Nightcore only; Nastasya 2 Nightcore tracks only; Gelya gentle Nightcore first!)
  bossMusic: {
    roma: assetPath('assets/audio/music/deathbyromy.mp3'),
    esya: [
      assetPath('assets/audio/music/track_6.mp3'),
      assetPath('assets/audio/music/battle.mp3'),
    ],
    li: assetPath('assets/audio/music/li_nightcore.mp3'),
    nastasya: [
      assetPath('assets/audio/music/nastasya_nightcore_1.mp3'),
      assetPath('assets/audio/music/nastasya_nightcore_2.mp3'),
    ],
    gelya: assetPath('assets/audio/music/gelya_nightcore.mp3'),
  } as Partial<Record<string, string | readonly string[]>>,

  // Personal New Year voice greetings from Troakar after defeating secret bosses
  secretGreetings: {
    esya: assetPath('assets/audio/greetings/esya.mp3'),
    nastasya: assetPath('assets/audio/greetings/nastasya.mp3'),
    gelya: assetPath('assets/audio/greetings/gelya.mp3'),
    li: assetPath('assets/audio/greetings/li.mp3'),
  } as Partial<Record<string, string>>,

  // Future custom character voice lines
  voices: {} as Partial<Record<string, Partial<Record<VoiceCue, string[]>>>>,
} as const;
