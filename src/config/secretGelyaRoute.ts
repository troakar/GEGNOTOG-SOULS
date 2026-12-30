// Secret encounters remain outside regular campaign progression.
const query = new URLSearchParams(location.search);
const requested = (name: string) => [...query.keys()].some(k => k.trim().toUpperCase() === name)
  || query.get('boss')?.trim().toUpperCase() === name
  || location.hash.slice(1).trim().toUpperCase() === name;
export const IS_LI = requested('LI');
export const IS_GELYA = !IS_LI && requested('GELYA');
export const SECRET_BOSS = IS_LI ? 'li' : IS_GELYA ? 'gelya' : null;
export const SECRET_LEVEL = IS_LI ? 'li_punk_club' : IS_GELYA ? 'onega_solar' : null;
