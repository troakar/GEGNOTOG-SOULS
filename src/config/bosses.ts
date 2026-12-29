import { FACES } from './assets';

export type PuppetOutfit =
  | 'knight'
  | 'gunner'
  | 'shaman'
  | 'tailor'
  | 'heretic'
  | 'street'
  | 'matriarch';

export interface BodyStyleConfig {
  outfit: PuppetOutfit;
  torsoWidth: number;
  torsoHeight: number;
  limbLength: number;
  limbWidth: number;
  primary: string;
  secondary: string;
  accent: string;
  trim: string;
  skin: string;
}

export type BossAttackDef =
  | {
      type: 'volley';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      count: number;
      countP2: number;
      spreadRad: number;
      speed: number;
      spriteKind: 'tangerine' | 'yarn' | 'pill' | 'statue' | 'needle' | 'tarot' | 'powderOrb';
      stagger?: number;
      returns?: boolean;
      rain?: boolean;
    }
  | {
      type: 'crescentWave';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      waves: number;
      spreadRad: number;
      speed: number;
      width: number;
    }
  | {
      type: 'radialWave';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      rings: number;
      fenrir?: boolean;
      speed: number;
      maxRadius: number;
    }
  | {
      type: 'beam';
      name: string;
      telegraphTrack: number;
      telegraphLock: number;
      duration: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      sweepRad: number;
      width: number;
    }
  | {
      type: 'hazardZones';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      shape: 'circle' | 'strip' | 'mayo' | 'thread';
      count: number;
      radius: number;
      duration: number;
      slowFactor?: number;
    }
  | {
      type: 'dash';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      speed: number;
      duration: number;
      feint?: boolean;
      leaveGhosts?: boolean;
      aesthetic?: 'espresso';
    }
  | {
      type: 'meleeCombo';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      hits: number;
      range: number;
    }
  | {
      type: 'orbitals';
      name: string;
      telegraph: number;
      recovery: number;
      damage: number;
      color: [number, number, number];
      orbCount: number;
      launchCount: number;
      speed: number;
    };

export interface BossDefinition {
  id: 'roma' | 'dasha' | 'troakar' | 'anekim' | 'gognitog';
  name: string;
  title: string;
  phase2Title: string;
  face: string;
  staticFace?: boolean;
  accent: string;
  maxHp: number;
  moveSpeed: number;
  moveSpeedP2: number;
  scale: number;
  headSize: number;
  headOffsetY: number;
  collapseBodyInP2?: boolean;
  jetHeadInP2?: boolean;
  hasDante?: boolean;
  hasNyusya?: boolean;
  hasMascot1c?: boolean;
  introQuote: string;
  cardBio: string;
  victoryQuote: string;
  summonBanner?: string;
  phase2Banner?: string;
  body: BodyStyleConfig;
  attacks: BossAttackDef[];
  finale?: BossAttackDef[];
}

export const BOSS_ROSTER: BossDefinition[] = [
  {
    id: 'roma',
    name: 'РОМА',
    title: 'РОМА — СОБСТВЕННИК ПОМЕЩЕНИЯ, ШАМАН LINUX И ПРОФЕССОР ГОГНИТИВИСТИКИ НА МАРСЕ',
    phase2Title: 'DANTE: RAGNAROK — ВНЕШТАТНЫЙ СОТРУДНИК ПО ОТКУСЫВАНИЮ ЕБАЛА',
    cardBio: '«Проживает на Удельной. Настоятельно рекомендует разуться, иначе нахуй.»',
    introQuote: '«Добро пожаловать. Ваше присутствие не согласовано, тапок нет, собираю вам ядро с нуля.»',
    victoryQuote: '«Хозяин квартиры временно не при исполнении. Просьба не наступать в прихожей, блять.»',
    summonBanner: 'ДАНТЕ — ТРЁХКРАТНЫЙ ЧЕМПИОН ПО ГОСТЕПРИИМСТВУ',
    phase2Banner: 'DANTE: RAGNAROK — ВНЕШТАТНЫЙ СОТРУДНИК ПО ОТКУСЫВАНИЮ ЕБАЛА',
    face: FACES.roma,
    accent: '#42b8ff',
    maxHp: 480,
    moveSpeed: 3.65,
    moveSpeedP2: 4.95,
    scale: 1.0,
    headSize: 1.85,
    headOffsetY: 3.72,
    hasDante: true,
    body: {
      outfit: 'shaman',
      torsoWidth: 52,
      torsoHeight: 96,
      limbLength: 56,
      limbWidth: 16,
      primary: '#1e2028',
      secondary: '#2f3444',
      accent: '#42b8ff',
      trim: '#8ad4ff',
      skin: '#e8c4aa',
    },
    finale: [
      {type:'radialWave',name:'Прыжок Фенрира',fenrir:true,telegraph:1.28,recovery:.85,
        damage:11,color:[.19,.88,1],rings:1,speed:8,maxRadius:8.5},
      {type:'radialWave',name:'Вой двух миров',fenrir:true,telegraph:1.5,recovery:1,
        damage:8,color:[.58,.74,1],rings:2,speed:7,maxRadius:10},
    ],
    attacks: [
      {
        type: 'volley',
        name: 'Мандариновый залп',
        telegraph: 0.85,
        recovery: 0.65,
        damage: 6,
        color: [1.0, 0.56, 0.14],
        count: 3,
        countP2: 5,
        spreadRad: 0.28,
        speed: 9.2,
        spriteKind: 'tangerine',
      },
      {
        type: 'radialWave',
        name: 'Басовая волна',
        telegraph: 0.95,
        recovery: 0.72,
        damage: 8,
        color: [0.26, 0.72, 1.0],
        rings: 1,
        speed: 8.4,
        maxRadius: 11.5,
      },
      {
        type: 'hazardZones',
        name: 'Linux Kernel Panic',
        telegraph: 0.85,
        recovery: 0.68,
        damage: 7,
        color: [0.18, 0.92, 0.5],
        shape: 'circle',
        count: 3,
        radius: 1.85,
        duration: 2.3,
      },
    ],
  },
  {
    id: 'dasha',
    name: 'ДАША',
    title: 'ДАША — ЗАВЕДУЮЩАЯ ОТДЕЛОМ ТРИКОТАЖА И КАСТОМИЗАЦИИ ЛИЧНОГО СОСТАВА',
    phase2Title: 'КИНЕТИЧЕСКАЯ ПРЯЖА — НЕПРОПОРЦИОНАЛЬНЫЙ 3D-КЛУБОК',
    cardBio: '«Осуществляет принудительную подгонку граждан по фигуре. Без анестезии.»',
    introQuote: '«Согласно регламенту, сейчас мы вам немного перешьём организм. Стойте смирно, заебали.»',
    victoryQuote: '«Претензии по качеству швов не принимаются. Проходите дальше, хуй с вами.»',
    summonBanner: 'НЮСЯ — ШИНШИЛЛА КАТЕГОРИИ «А» (НЕ ГЛАДИТЬ, ПИЗДА РУКАМ)',
    phase2Banner: 'КИНЕТИЧЕСКАЯ ПРЯЖА — НЕПРОПОРЦИОНАЛЬНЫЙ 3D-КЛУБОК',
    face: FACES.dasha,
    accent: '#ff5c8a',
    maxHp: 500,
    moveSpeed: 3.75,
    moveSpeedP2: 5.05,
    scale: 0.98,
    headSize: 1.85,
    headOffsetY: 3.68,
    hasNyusya: true,
    body: {
      outfit: 'tailor',
      torsoWidth: 50,
      torsoHeight: 92,
      limbLength: 54,
      limbWidth: 16,
      primary: '#221c28',
      secondary: '#ff5c8a',
      accent: '#ffcf4d',
      trim: '#4de0b2',
      skin: '#f0cdb8',
    },
    finale: [
      {type:'volley',name:'Спицы веером',spriteKind:'needle',telegraph:1.15,recovery:.75,
        damage:8,color:[1,.28,.66],count:7,countP2:7,speed:13,spreadRad:.27},
      {type:'volley',name:'Обратная вязка',spriteKind:'needle',telegraph:1.35,recovery:1,
        damage:9,color:[.29,1,.87],count:5,countP2:5,speed:12,spreadRad:.31,stagger:.13,returns:true},
    ],
    attacks: [
      {
        type: 'volley',
        name: 'Клубки пряжи',
        telegraph: 0.82,
        recovery: 0.62,
        damage: 6,
        color: [1.0, 0.36, 0.56],
        count: 3,
        countP2: 5,
        spreadRad: 0.3,
        speed: 8.8,
        spriteKind: 'yarn',
      },
      {
        type: 'hazardZones',
        name: 'Текстильная ловушка',
        telegraph: 0.82,
        recovery: 0.65,
        damage: 5,
        color: [0.95, 0.42, 0.72],
        shape: 'thread',
        count: 3,
        radius: 2.1,
        duration: 3.6,
        slowFactor: 0.52,
      },
      {
        type: 'dash',
        name: 'Кастомизация',
        telegraph: 0.72,
        recovery: 0.68,
        damage: 8,
        color: [1.0, 0.78, 0.25],
        speed: 19.5,
        duration: 0.42,
      },
    ],
  },
  {
    id: 'troakar',
    name: 'TROAKAR',
    title: 'TROAKAR — ГЛАВНЫЙ АРХИТЕКТОР DIVINE 26 И ЗАЛОЖНИК БИТРИКСА',
    phase2Title: '1С: ПРЕДПРИЯТИЕ — ПРОБУЖДЁННЫЙ УЖАС БУХГАЛТЕРСКОГО УЧЁТА',
    cardBio: '«Превращает бытовую нищету в культурную институцию. Нестабилен после деплоя.»',
    introQuote: '«В рамках оптимизации пространства мы перевели ваш позвоночник в 26-ступенный строй. Терпите.»',
    victoryQuote: '«Ответственный за всё это блядство временно выведен из эксплуатации. База данных повреждена.»',
    summonBanner: '1С: ПРЕДПРИЯТИЕ — ПРОБУЖДЁННЫЙ УЖАС БУХГАЛТЕРСКОГО УЧЁТА',
    phase2Banner: '1С: ПРЕДПРИЯТИЕ — «Нарушение последовательности проведения документов. Вам пиздец.»',
    face: FACES.troakar,
    accent: '#c98aff',
    maxHp: 550,
    moveSpeed: 3.55,
    moveSpeedP2: 4.95,
    scale: 1.06,
    headSize: 1.85,
    headOffsetY: 3.98,
    hasMascot1c: true,
    body: {
      outfit: 'heretic',
      torsoWidth: 48,
      torsoHeight: 112,
      limbLength: 62,
      limbWidth: 14,
      primary: '#18141f',
      secondary: '#2d2438',
      accent: '#c98aff',
      trim: '#e4e8f0',
      skin: '#eed8cc',
    },
    finale: [
      {type:'volley',name:'Луразидон',spriteKind:'pill',telegraph:1.1,recovery:.78,
        damage:7,color:[.29,1,.9],count:7,countP2:7,speed:10,spreadRad:.21,stagger:.085},
      {type:'volley',name:'Гнев фараонов',spriteKind:'statue',telegraph:1.52,recovery:1.05,
        damage:16,color:[1,.65,.18],count:3,countP2:3,speed:8,spreadRad:.52,stagger:.22},
    ],
    attacks: [
      {
        type: 'crescentWave',
        name: 'Спектральный кластер',
        telegraph: 0.9,
        recovery: 0.68,
        damage: 8,
        color: [0.76, 0.46, 1.0],
        waves: 3,
        spreadRad: 0.34,
        speed: 9.6,
        width: 3.0,
      },
      {
        type: 'hazardZones',
        name: 'Микротональный разрыв',
        telegraph: 0.95,
        recovery: 0.7,
        damage: 7,
        color: [0.95, 0.28, 0.62],
        shape: 'strip',
        count: 3,
        radius: 1.15,
        duration: 1.4,
      },
      {
        type: 'orbitals',
        name: 'Divine 26',
        telegraph: 0.75,
        recovery: 0.72,
        damage: 6,
        color: [0.88, 0.72, 1.0],
        orbCount: 26,
        launchCount: 6,
        speed: 10.2,
      },
    ],
  },
  {
    id: 'anekim',
    name: 'АНЕКИМ',
    title: 'АНЕКИМ — SPECIAL GUEST, ГОТИЧЕСКИЙ БАРИСТА БЕЗ АТТЕСТАЦИИ',
    phase2Title: 'ЧЕРТИ ИЗ ТИХОГО ОМУТА — ПОСТОЯННАЯ ПРОПИСКА (ПОПРОБУЙ ВЫСЕЛИ, СУКА)',
    cardBio: '«По данным редакции, держит чертей по постоянной регистрации. Справка о магии в розыске.»',
    introQuote: '«Приглашения были разосланы до вашего рождения. Вам не пришло, потому что идите нахуй.»',
    victoryQuote: '«Специальный гость удалился на перекур. Вопрос его магической профпригодности по-прежнему хуй пойми где.»',
    phase2Banner: 'ЧЕРТИ ИЗ ТИХОГО ОМУТА — ПОСТОЯННАЯ ПРОПИСКА (ПОПРОБУЙ ВЫСЕЛИ, СУКА)',
    face: FACES.anekim,
    accent: '#46e09e',
    maxHp: 490,
    moveSpeed: 4.2,
    moveSpeedP2: 5.5,
    scale: 0.98,
    headSize: 1.85,
    headOffsetY: 3.68,
    body: {
      outfit: 'street',
      torsoWidth: 56,
      torsoHeight: 94,
      limbLength: 54,
      limbWidth: 19,
      primary: '#262e36',
      secondary: '#424c58',
      accent: '#46e09e',
      trim: '#f2f4f8',
      skin: '#e7c1a5',
    },
    finale: [
      {type:'volley',name:'Старшие арканы',spriteKind:'tarot',telegraph:1.1,recovery:.74,
        damage:7,color:[1,.78,.28],count:9,countP2:9,speed:9,spreadRad:.29,stagger:.06},
      {type:'volley',name:'Перевёрнутый расклад',spriteKind:'tarot',telegraph:1.2,recovery:.95,
        damage:9,color:[.82,.38,1],count:5,countP2:5,speed:10,spreadRad:.35,returns:true},
    ],
    attacks: [
      {
        type: 'dash',
        name: 'Эспрессо-дэш',
        aesthetic: 'espresso',
        telegraph: 0.72,
        recovery: 0.56,
        damage: 8,
        color: [0.95, 0.32, 0.16],
        speed: 23.0,
        duration: 0.4,
        leaveGhosts: true,
      },
      {
        type: 'volley',
        name: 'Люксовый контуринг',
        telegraph: 0.85,
        recovery: 0.62,
        damage: 7,
        color: [1.0, 0.44, 0.71],
        count: 5,
        countP2: 7,
        spreadRad: 0.28,
        speed: 9.8,
        spriteKind: 'powderOrb',
        stagger: 0.06,
      },
      {
        type: 'meleeCombo',
        name: 'Зеркальное комбо',
        telegraph: 0.72,
        recovery: 0.66,
        damage: 6,
        color: [0.55, 0.96, 0.86],
        hits: 3,
        range: 4.2,
      },
    ],
  },
  {
    id: 'gognitog',
    name: 'ГОГНИТОГ',
    title: 'ГОГНИТОГ — ВЕРХОВНАЯ АДМИНИСТРАЦИЯ, МАТЬ ТУРБОСЛИЗИ И ФИНАНСОВОГО НЕБЫТИЯ',
    phase2Title: 'ГОГНИТОГ (АВТОНОМНЫЙ МОДУЛЬ) — ГОЛОВА СНЯТА С БАЛАНСА',
    cardBio: '«Источник коллективных вибраций. Вопросы наличности не комментирует.»',
    introQuote: '«Настоящим уведомляю: вы охуели входить без пропуска. Приготовьтесь к вибрациям.»',
    victoryQuote: '«Администрация с крайним неудовольствием фиксирует ваш допуск. С наступающим, сука.»',
    phase2Banner: 'ГОГНИТОГ (АВТОНОМНЫЙ МОДУЛЬ) — ГОЛОВА СНЯТА С БАЛАНСА',
    face: FACES.gognitogHead,
    staticFace: true,
    accent: '#f0b84e',
    maxHp: 660,
    moveSpeed: 3.4,
    moveSpeedP2: 5.7,
    scale: 1.12,
    headSize: 2.0,
    headOffsetY: 4.25,
    collapseBodyInP2: true,
    jetHeadInP2: true,
    body: {
      outfit: 'matriarch',
      torsoWidth: 74,
      torsoHeight: 112,
      limbLength: 58,
      limbWidth: 20,
      primary: '#66121b',
      secondary: '#961e26',
      accent: '#f0b84e',
      trim: '#fff0be',
      skin: '#dfd4c4',
    },
    attacks: [
      {
        type: 'beam',
        name: 'Третий глаз',
        telegraphTrack: 0.6,
        telegraphLock: 0.62,
        duration: 1.0,
        recovery: 0.78,
        damage: 5,
        color: [1.0, 0.42, 0.14],
        sweepRad: 0.65,
        width: 1.4,
      },
      {
        type: 'hazardZones',
        name: 'Майонезный потоп',
        telegraph: 0.82,
        recovery: 0.65,
        damage: 5,
        color: [0.98, 0.92, 0.66],
        shape: 'mayo',
        count: 3,
        radius: 2.2,
        duration: 4.0,
      },
      {
        type: 'radialWave',
        name: 'Коллективные вибрации',
        telegraph: 0.95,
        recovery: 0.75,
        damage: 8,
        color: [1.0, 0.62, 0.22],
        rings: 2,
        speed: 8.2,
        maxRadius: 12.0,
      },
      {
        type: 'volley',
        name: 'Благотворительность',
        telegraph: 0.8,
        recovery: 0.62,
        damage: 6,
        color: [1.0, 0.52, 0.1],
        count: 5,
        countP2: 7,
        spreadRad: 0.26,
        speed: 9.5,
        spriteKind: 'tangerine',
        rain: true,
      },
    ],
  },
];

export const PLAYER_KNIGHT_STYLE: BodyStyleConfig = {
  outfit: 'knight',
  torsoWidth: 54,
  torsoHeight: 92,
  limbLength: 52,
  limbWidth: 16,
  primary: '#465062',
  secondary: '#262b36',
  accent: '#c92e2e',
  trim: '#e4be6a',
  skin: '#e0bfa8',
};

export const PLAYER_GUNNER_STYLE: BodyStyleConfig = {
  outfit: 'gunner',
  torsoWidth: 56,
  torsoHeight: 92,
  limbLength: 52,
  limbWidth: 17,
  primary: '#3c4452',
  secondary: '#1e222b',
  accent: '#d63834',
  trim: '#f0c858',
  skin: '#e0bfa8',
};
