// The encounter is opt-in. No regular campaign slot or unlock flag is created.
const query = new URLSearchParams(location.search);
export const IS_GELYA = [...query.keys()].some(k => k.trim().toUpperCase() === 'GELYA')
  || query.get('boss')?.trim().toUpperCase() === 'GELYA'
  || location.hash.slice(1).trim().toUpperCase() === 'GELYA';
