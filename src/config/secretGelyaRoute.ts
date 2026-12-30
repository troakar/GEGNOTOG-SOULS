// Secret encounters remain outside regular campaign progression.
const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const requested = (name: string) =>
  [...query.keys()].some((k) => k.trim().toUpperCase() === name) ||
  query.get('boss')?.trim().toUpperCase() === name ||
  (typeof location !== 'undefined' && location.hash.slice(1).trim().toUpperCase() === name);

export const IS_ESYA = requested('ESYA');
export const IS_NASTASYA = !IS_ESYA && requested('NASTASYA');
export const IS_LI = !IS_ESYA && !IS_NASTASYA && requested('LI');
export const IS_GELYA = !IS_ESYA && !IS_NASTASYA && !IS_LI && requested('GELYA');

export const SECRET_BOSS: 'esya' | 'nastasya' | 'gelya' | 'li' | null = IS_ESYA
  ? 'esya'
  : IS_NASTASYA
    ? 'nastasya'
    : IS_LI
      ? 'li'
      : IS_GELYA
        ? 'gelya'
        : null;

export const SECRET_LEVEL: 'juicy_nightclub' | 'doom_dock' | 'li_punk_club' | 'onega_solar' | null = IS_ESYA
  ? 'juicy_nightclub'
  : IS_NASTASYA
    ? 'doom_dock'
    : IS_LI
      ? 'li_punk_club'
      : IS_GELYA
        ? 'onega_solar'
        : null;

export const SECRETS_MENU_UNLOCKED =
  Boolean(SECRET_BOSS) || requested('SECRET') || requested('SECRETS') || requested('ALL');

const greetingRaw = (query.get('GREETING') ?? query.get('greeting') ?? '').trim().toUpperCase();
export const SECRET_GREETING_PREVIEW: 'esya' | 'nastasya' | 'gelya' | 'li' | null =
  greetingRaw === 'ESYA'
    ? 'esya'
    : greetingRaw === 'NASTASYA'
      ? 'nastasya'
      : greetingRaw === 'GELYA'
        ? 'gelya'
        : greetingRaw === 'LI'
          ? 'li'
          : null;
