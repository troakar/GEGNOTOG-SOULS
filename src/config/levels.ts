import type { BossDefinition } from './bosses';

export interface LevelConfig {
  id: string;
  secret?: boolean;
  numeral: string;
  name: string;
  defaultBossId: BossDefinition['id'];
  hpMult: number;
  floor: string;
  wall: string;
  fog: string;
  density: number;
  sky: string;
  sun: string;
  glow: string;
  grade: string;
  sides: number;
  pattern: 'parquet' | 'concrete' | 'ice' | 'sand' | 'marble' | 'stone' | 'club' | 'dock';
  pool: string[];
  anchors: [string, number, number, number, number?][];
  particles?: 'snow' | 'dust';
}

export const LEVELS: LevelConfig[] = [
  {
    id:'udelnaya_apartment', numeral:'I', name:'КВАРТИРА НА УДЕЛЬНОЙ', defaultBossId:'roma', hpMult:.9,
    floor:'#96654a', wall:'#a07762', fog:'#483032', density:.016, sky:'#ebccbd', sun:'#ffcf8d',
    glow:'#ff9941', grade:'#fff1df', sides:8, pattern:'parquet',
    pool:['linux','desk','radiator','fir','couch','fruit','salad'],
    anchors:[['wallpaper',-5.2,13.9,5.2],['couch',-4.8,12.3,4.2],['desk',4.2,12.8,3.6],['linux',4.2,12.3,2.0,1.8],['props/santa_pigeon',-8.2,10.6,2.1],['props/christmas_tree',8.4,10.8,4.0]],
  },
  {
    id:'ozon_purgatory', numeral:'II', name:'ЧИСТИЛИЩЕ OZON', defaultBossId:'dasha', hpMult:1.0,
    floor:'#576581', wall:'#354686', fog:'#24213e', density:.018, sky:'#aacdff', sun:'#ffafd9',
    glow:'#55ceff', grade:'#e1eaff', sides:12, pattern:'concrete',
    pool:['boxes','rack','receipts','counter','atm','terminal'],
    anchors:[['rack',-5.5,13.2,5.0],['counter',0,13.2,4.4],['rack',5.5,13.2,5.0],['props/santa_pigeon',8.8,10.5,2.0],['props/cursed_tv',-8.8,10.8,2.7]],
  },
  {
    id:'midnight_park', numeral:'III', name:'ПОЛУНОЧНЫЙ ПАРК', defaultBossId:'anekim', hpMult:1.05,
    floor:'#92b3de', wall:'#263b61', fog:'#11274d', density:.024, sky:'#729ce8', sun:'#88a9ec',
    glow:'#ffad4d', grade:'#dbeaff', sides:24, pattern:'ice', particles:'snow',
    pool:['bench','tree','fir','bin','fence'],
    anchors:[['bench',0,13.3,3.8],['tree',-8.2,12.4,6.0],['fir',8.2,12.4,6.0],['lights',0,13.4,7.0,2.2],['props/santa_pigeon',-5.5,12.2,2.0],['props/olivier_monk',6.4,11.8,3.1]],
  },
  {
    id:'dead_matter_desert', numeral:'IV', name:'МЁРТВАЯ МАТЕРИЯ', defaultBossId:'troakar', hpMult:1.1,
    floor:'#d4ac7d', wall:'#996b4d', fog:'#e4b487', density:.024, sky:'#e2c5ad', sun:'#ffcf88',
    glow:'#ffe7a4', grade:'#ffecd5', sides:10, pattern:'sand', particles:'dust',
    pool:['rock','relief','pharaoh','obelisk','stairs'],
    anchors:[['arch',-4.8,13.4,5.8],['obelisk',5.5,13.2,5.2],['props/olivier_monk',-8.4,11.2,3.2],['props/solar_eye',8.4,11.2,3.1]],
  },
  {
    id:'gognitog_palace', numeral:'V', name:'ДВОРЕЦ ГОГНИТОГ', defaultBossId:'troakar', hpMult:1.15,
    floor:'#743746', wall:'#652943', fog:'#32192b', density:.016, sky:'#d8abcc', sun:'#ffcf89',
    glow:'#ffbe4a', grade:'#ffebec', sides:16, pattern:'marble',
    pool:['pillar','banner','rope','altar','fruit','pharaoh'],
    anchors:[['throne',0,13.3,5.2],['pillar',-4.8,13.2,5.0],['pillar',4.8,13.2,5.0],['props/olivier_monk',-8.2,11.4,3.2],['props/gognitog_icon',8.2,11.4,3.2],['props/mayo_chalice',2.8,12.6,2.3]],
  },
  {
    id:'net_nala_dendur', numeral:'VI', name:'NET NALA · ХРАМ ДЕНДУРА', defaultBossId:'gognitog', hpMult:1.22,
    floor:'#b6a48a', wall:'#c29258', fog:'#24394b', density:.013, sky:'#abd8ff', sun:'#ffd085',
    glow:'#ffbd58', grade:'#fff3df', sides:20, pattern:'stone', particles:'dust',
    pool:['rope','fruit','case','pharaoh','relief','altar'],
    anchors:[['rope',-4,13.9,3],['rope',4,13.9,3],['fruit',5.9,13.2,1.8],['podium',-6,13.0,2],
      ['salad',-6,12.9,1.8,1.55],['lights',-8,14.2,4.8,3],['lights',8,14.2,4.8,3],['altar',8,12.5,2.6],
      ['props/olivier_monk',-9.2,10.8,3.2],['props/gognitog_bust',9.2,10.8,3.3],['props/tangerine_altar',-2.8,13.1,2.5]],
  },
  {
    id:'juicy_nightclub', secret:true, numeral:'★', name:'JUICY NIGHTCLUB', defaultBossId:'esya', hpMult:1.0,
    floor:'#fff0ff', wall:'#36274e', fog:'#170d28', density:.011, sky:'#e4ceff', sun:'#ffd9fb',
    glow:'#f65dcf', grade:'#ffe7ff', sides:16, pattern:'club',
    pool:[], anchors:[],
  },
  {
    id:'doom_dock', secret:true, numeral:'☾', name:'ABYSSAL DOCK · МЁРТВАЯ ГАВАНЬ', defaultBossId:'nastasya', hpMult:1.0,
    floor:'#b9bdc7', wall:'#424a56', fog:'#3b4653', density:.014, sky:'#a2b3c9', sun:'#c5d0e0',
    glow:'#8bacc6', grade:'#dce4ef', sides:16, pattern:'dock', pool:[], anchors:[],
  },
  {
    id:'onega_solar', secret:true, numeral:'☼', name:'ОНЕГА · БЕЛОЕ МОРЕ', defaultBossId:'gelya', hpMult:1,
    floor:'#e3c3cf', wall:'#98daf5', fog:'#c0e8fa', density:.004, sky:'#def8ff', sun:'#fff0af',
    glow:'#ff8bc5', grade:'#ffffff', sides:20, pattern:'concrete', pool:[], anchors:[],
  },
  {
    id:'li_punk_club', secret:true, numeral:'⚡', name:'TURBOTRANCE · ПАНК-КЛУБ', defaultBossId:'li', hpMult:1,
    floor:'#7d536e', wall:'#51374f', fog:'#26182c', density:.008, sky:'#2f203c', sun:'#6cb9ff',
    glow:'#ff419f', grade:'#f8d8ff', sides:20, pattern:'parquet', pool:[], anchors:[],
  },
];

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
