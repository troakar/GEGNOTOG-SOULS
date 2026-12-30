/**
 * Asset paths, world sprite dimensions, vector bodies, faces, and props.
 * Replace files inside `public/assets/` using the exact same filenames
 * to swap visuals without touching game logic.
 */
export function assetPath(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedRel = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedRel}`;
}

export interface SpriteAssetConfig {
  path: string;
  width: number;
  height: number;
  yOffset: number;
}

export const FACES = {
  namelessMask: assetPath('assets/faces/nameless_mask.png'),
  gognitogFaces: assetPath('assets/fighters/gognitog_faces.webp'),
  gognitogHead: assetPath('assets/faces/gognitog_head.png'),
  esya: assetPath('assets/fighters/esya_faces.webp'),
  nastasya: assetPath('assets/fighters/nastasya_faces.webp'),
  roma: assetPath('assets/faces/roma.png'),
  troakar: assetPath('assets/faces/troakar.png'),
  anekim: assetPath('assets/faces/anekim.png'),
  dasha: assetPath('assets/faces/dasha.png'),
} as const;

export const CREATURES = {
  dante: assetPath('assets/creatures/dante.png'),
  danteRagnarok: assetPath('assets/creatures/dante_ragnarok.png'),
  nyusya: assetPath('assets/creatures/nyusya.png'),
  mascot1c: assetPath('assets/creatures/mascot_1c.png'),
  madp1g: assetPath('assets/creatures/madp1g_idle.webp'),
} as const;

export const BODIES = {
  heroKnight: assetPath('assets/bodies/hero_knight.svg'),
  heroGunner: assetPath('assets/bodies/hero_gunner.svg'),
  heroRogue: assetPath('assets/bodies/hero_rogue.svg'),
  heroMage: assetPath('assets/bodies/hero_mage.svg'),
  heroBerserk: assetPath('assets/bodies/hero_berserk.svg'),
  bossLord: assetPath('assets/bodies/boss_lord.svg'),
  bossHalo: assetPath('assets/bodies/boss_halo.svg'),
} as const;

export interface HeroConfig {
  id: 'roma' | 'dasha' | 'anekim' | 'troakar';
  name: string;
  bossTitle: string;
  bossPhase2Title: string;
  face: string;
  body: string;
  accent: string;
}

export const HERO_ROSTER: HeroConfig[] = [
  {
    id: 'roma',
    name: 'ROMA',
    bossTitle: 'ROMA, РЫЦАРЬ ОЛИВЬЕ',
    bossPhase2Title: 'ROMA, ПАРЯЩАЯ ГОЛОВА',
    face: FACES.roma,
    body: BODIES.heroKnight,
    accent: '#d6453a',
  },
  {
    id: 'dasha',
    name: 'ДАША',
    bossTitle: 'ДАША, ПОВЕЛИТЕЛЬНИЦА ДОНАТІКОВ',
    bossPhase2Title: 'ДАША, ВОЗНЕСЁННАЯ ГОЛОВА',
    face: FACES.dasha,
    body: BODIES.heroRogue,
    accent: '#e64e6c',
  },
  {
    id: 'anekim',
    name: 'АНЕКИМ',
    bossTitle: 'АНЕКИМ, ХРАНИТЕЛЬ КОВРА',
    bossPhase2Title: 'АНЕКИМ, ПАРЯЩАЯ ГОЛОВА',
    face: FACES.anekim,
    body: BODIES.heroMage,
    accent: '#5cb8ff',
  },
  {
    id: 'troakar',
    name: 'TROAKAR',
    bossTitle: 'GOGNITOG, THE LAST OLIVIER',
    bossPhase2Title: 'GOGNITOG, ASCENDED HEAD',
    face: FACES.troakar,
    body: BODIES.heroBerserk,
    accent: '#f0b84e',
  },
];

function propAsset(name: string, width: number, height: number): SpriteAssetConfig {
  return {
    path: assetPath(`assets/props/${name}.png`),
    width,
    height,
    yOffset: height * 0.5,
  };
}

export const PROPS = {
  // Original demo location sheet
  armchair: propAsset('armchair', 3.4, 3.6),
  retro_pc: propAsset('retro_pc', 2.8, 2.2),
  olivier_bowl: propAsset('olivier_bowl', 2.5, 1.8),
  christmas_tree: propAsset('christmas_tree', 3.1, 5.4),
  ozon_boxes: propAsset('ozon_boxes', 2.4, 4.0),
  radiator: propAsset('radiator', 2.8, 3.0),
  stool: propAsset('stool', 1.8, 2.4),
  tangerine_table: propAsset('tangerine_table', 3.6, 3.6),
  sewing_machine: propAsset('sewing_machine', 2.8, 2.1),
  mayo_pedestal: propAsset('mayo_pedestal', 2.8, 4.0),
  wardrobe: propAsset('wardrobe', 3.8, 5.2),
  santa_pigeon: propAsset('santa_pigeon', 2.0, 1.95),
  ozon_card: propAsset('ozon_card', 3.6, 2.6),
  donation_box: propAsset('donation_box', 2.2, 2.8),
  floor_lamp: propAsset('floor_lamp', 1.7, 4.3),
  crowned_tangerine: propAsset('crowned_tangerine', 2.5, 3.0),

  // New Gognitog cathedral sheet
  gognitog_bust: propAsset('gognitog_bust', 3.6, 4.2),
  gognitog_icon: propAsset('gognitog_icon', 3.0, 3.8),
  tangerine_altar: propAsset('tangerine_altar', 3.5, 3.8),
  eye_banner: propAsset('eye_banner', 3.1, 4.7),
  gognitog_monolith: propAsset('gognitog_monolith', 3.8, 6.2),
  eye_obelisk: propAsset('eye_obelisk', 3.4, 5.6),
  olivier_golem: propAsset('olivier_golem', 3.8, 3.5),
  leopard_throne: propAsset('leopard_throne', 4.6, 5.4),
  olivier_monk: propAsset('olivier_monk', 3.0, 3.6),
  solar_eye: propAsset('solar_eye', 3.6, 3.6),
  sacred_potato: propAsset('sacred_potato', 3.2, 3.4),
  cursed_tv: propAsset('cursed_tv', 3.1, 2.8),
  tangerine_hand: propAsset('tangerine_hand', 3.2, 3.6),
  buff_tangerine: propAsset('buff_tangerine', 2.7, 3.1),
  mayo_chalice: propAsset('mayo_chalice', 2.8, 3.6),
  gognitog_gargoyle: propAsset('gognitog_gargoyle', 3.6, 4.1),
} as const;

export type PropKey = keyof typeof PROPS;

export const ASSETS = {
  player: {
    path: assetPath('assets/sprites/player.png'),
    width: 2.35,
    height: 2.55,
    yOffset: 1.24,
  } satisfies SpriteAssetConfig,

  bossPhase1: {
    path: assetPath('assets/sprites/boss_phase1.png'),
    width: 4.9,
    height: 5.2,
    yOffset: 2.5,
  } satisfies SpriteAssetConfig,

  bossPhase2Head: {
    path: assetPath('assets/sprites/boss_phase2_head.png'),
    width: 4.7,
    height: 4.7,
    yOffset: 2.35,
  } satisfies SpriteAssetConfig,

  tangerine: {
    path: assetPath('assets/sprites/tangerine.png'),
    width: 1.0,
    height: 1.15,
    yOffset: 0.52,
  } satisfies SpriteAssetConfig,

  olivier: {
    path: assetPath('assets/sprites/olivier.png'),
    width: 1.1,
    height: 0.85,
    yOffset: 0.45,
  } satisfies SpriteAssetConfig,

  mayoGlob: {
    path: assetPath('assets/sprites/mayo_glob.png'),
    width: 1.1,
    height: 1.1,
    yOffset: 0.55,
  } satisfies SpriteAssetConfig,

  slash: {
    path: assetPath('assets/fx/slash.png'),
    width: 3.1,
    height: 2.4,
    yOffset: 1.2,
  } satisfies SpriteAssetConfig,

  particle: assetPath('assets/fx/particle.png'),
  mayoPuddle: assetPath('assets/fx/mayo_puddle.png'),

  vfx: {
    slash: assetPath('assets/vfx/fx_slash.png'),
    crescent: assetPath('assets/vfx/fx_crescent.png'),
    shockwave: assetPath('assets/vfx/fx_shockwave.png'),
    arcaneSigil: assetPath('assets/vfx/fx_arcane_sigil.png'),
    healLotus: assetPath('assets/vfx/fx_heal_lotus.png'),
    flare: assetPath('assets/vfx/fx_flare.png'),
    spark: assetPath('assets/vfx/fx_spark.png'),
    beamCore: assetPath('assets/vfx/fx_beam_core.png'),
    groundCrack: assetPath('assets/vfx/fx_ground_crack.png'),
    orb: assetPath('assets/vfx/fx_orb.png'),
    slashSheet: assetPath('assets/vfx/fx_slash_sheet.png'),
    explosionSheet: assetPath('assets/vfx/fx_explosion_sheet.png'),
    shockwaveSheet: assetPath('assets/vfx/fx_shockwave_sheet.png'),
    orbSheet: assetPath('assets/vfx/fx_orb_sheet.png'),
    beamSheet: assetPath('assets/vfx/fx_beam_sheet.png'),
  },

  faces: FACES,
  creatures: CREATURES,
  bodies: BODIES,
  props: PROPS,
} as const;
