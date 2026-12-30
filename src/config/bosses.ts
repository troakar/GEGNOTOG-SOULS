import { FACES, assetPath } from './assets';
import { IS_NASTASYA } from './secretGelyaRoute';

export type PuppetOutfit =
  | 'knight'
  | 'gunner'
  | 'shaman'
  | 'tailor'
  | 'heretic'
  | 'street'
  | 'matriarch'
  | 'esya'
  | 'nastasya';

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
  | { type: 'solarStrike'; name: string; telegraph: number; recovery: number; damage: number; color: [number, number, number]; radius: number; duration: number }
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
      spriteKind: 'tangerine' | 'yarn' | 'pill' | 'statue' | 'needle' | 'tarot' | 'powderOrb' | 'juicyBag' | 'creeper';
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
  id: 'roma' | 'dasha' | 'troakar' | 'anekim' | 'gognitog' | 'esya' | 'nastasya' | 'gelya' | 'li';
  secret?: boolean;
  name: string;
  title: string;
  phase2Title: string;
  face: string;
  staticFace?: boolean;
  accent: string;
  maxHp: number;
  healCharges?: number;
  healPercent?: number;
  healLabel?: string;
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
  hasMadp1g?: boolean;
  introQuote: string;
  cardBio: string;
  victoryQuote: string;
  summonBanner?: string;
  phase2Banner?: string;
  body: BodyStyleConfig;
  attacks: BossAttackDef[];
  finale?: BossAttackDef[];
}

// Secret invitation is session URL-only; do not persist via localStorage.
export const NASTASYA_ACCESS = IS_NASTASYA;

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
    maxHp: 640,
    healCharges: 1,
    healPercent: 0.18,
    healLabel: 'РОМА: СБОРКА ЯДРА (+HP)',
    moveSpeed: 3.9,
    moveSpeedP2: 5.25,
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
      {type:'radialWave',name:'Прыжок Фенрира',fenrir:true,telegraph:1.12,recovery:.72,
        damage:20,color:[.19,.88,1],rings:1,speed:9.2,maxRadius:9.0},
      {type:'radialWave',name:'Вой двух миров',fenrir:true,telegraph:1.28,recovery:.82,
        damage:15,color:[.58,.74,1],rings:2,speed:8.2,maxRadius:10.5},
    ],
    attacks: [
      {
        type: 'volley',
        name: 'Мандариновый залп',
        telegraph: 0.72,
        recovery: 0.56,
        damage: 11,
        color: [1.0, 0.56, 0.14],
        count: 4,
        countP2: 6,
        spreadRad: 0.25,
        speed: 10.6,
        spriteKind: 'tangerine',
      },
      {
        type: 'radialWave',
        name: 'Басовая волна',
        telegraph: 0.82,
        recovery: 0.62,
        damage: 15,
        color: [0.26, 0.72, 1.0],
        rings: 1,
        speed: 9.4,
        maxRadius: 12.0,
      },
      {
        type: 'hazardZones',
        name: 'Linux Kernel Panic',
        telegraph: 0.75,
        recovery: 0.58,
        damage: 12,
        color: [0.18, 0.92, 0.5],
        shape: 'circle',
        count: 3,
        radius: 1.95,
        duration: 2.6,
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
    maxHp: 700,
    healCharges: 1,
    healPercent: 0.2,
    healLabel: 'ДАША: ПРИНУДИТЕЛЬНАЯ ШТОПКА (+HP)',
    moveSpeed: 4.0,
    moveSpeedP2: 5.35,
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
      {type:'volley',name:'Спицы веером',spriteKind:'needle',telegraph:0.98,recovery:.64,
        damage:15,color:[1,.28,.66],count:7,countP2:8,speed:14.2,spreadRad:.24},
      {type:'volley',name:'Обратная вязка',spriteKind:'needle',telegraph:1.15,recovery:.8,
        damage:17,color:[.29,1,.87],count:5,countP2:6,speed:13.2,spreadRad:.28,stagger:.11,returns:true},
    ],
    attacks: [
      {
        type: 'volley',
        name: 'Клубки пряжи',
        telegraph: 0.7,
        recovery: 0.54,
        damage: 12,
        color: [1.0, 0.36, 0.56],
        count: 4,
        countP2: 6,
        spreadRad: 0.27,
        speed: 10.2,
        spriteKind: 'yarn',
      },
      {
        type: 'hazardZones',
        name: 'Текстильная ловушка',
        telegraph: 0.72,
        recovery: 0.56,
        damage: 10,
        color: [0.95, 0.42, 0.72],
        shape: 'thread',
        count: 3,
        radius: 2.25,
        duration: 4.0,
        slowFactor: 0.48,
      },
      {
        type: 'dash',
        name: 'Кастомизация',
        telegraph: 0.62,
        recovery: 0.56,
        damage: 16,
        color: [1.0, 0.78, 0.25],
        speed: 21.5,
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
    maxHp: 800,
    healCharges: 1,
    healPercent: 0.22,
    healLabel: 'TROAKAR: ВОССТАНОВЛЕНИЕ БАЗЫ 1С (+HP)',
    moveSpeed: 3.85,
    moveSpeedP2: 5.25,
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
      {type:'volley',name:'Луразидон',spriteKind:'pill',telegraph:0.95,recovery:.66,
        damage:14,color:[.29,1,.9],count:7,countP2:8,speed:11.4,spreadRad:.19,stagger:.075},
      {type:'volley',name:'Гнев фараонов',spriteKind:'statue',telegraph:1.28,recovery:.86,
        damage:28,color:[1,.65,.18],count:3,countP2:4,speed:9.4,spreadRad:.46,stagger:.19},
    ],
    attacks: [
      {
        type: 'crescentWave',
        name: 'Спектральный кластер',
        telegraph: 0.76,
        recovery: 0.56,
        damage: 16,
        color: [0.76, 0.46, 1.0],
        waves: 3,
        spreadRad: 0.3,
        speed: 11.2,
        width: 3.15,
      },
      {
        type: 'hazardZones',
        name: 'Микротональный разрыв',
        telegraph: 0.8,
        recovery: 0.58,
        damage: 13,
        color: [0.95, 0.28, 0.62],
        shape: 'strip',
        count: 3,
        radius: 1.25,
        duration: 1.7,
      },
      {
        type: 'orbitals',
        name: 'Divine 26',
        telegraph: 0.66,
        recovery: 0.6,
        damage: 12,
        color: [0.88, 0.72, 1.0],
        orbCount: 26,
        launchCount: 8,
        speed: 11.6,
      },
    ],
  },
  {
    id: 'anekim',
    name: 'АНЕКИМ',
    title: 'АНЕКИМ — SPECIAL GUEST, ГОТИЧЕСКИЙ БАРИСТА БЕЗ АТТЕСТАЦИИ',
    phase2Title: 'ЧЕРТИ ИЗ ТИХОГО ОМУТА — ПО РЕШЕНИЮ КОМИССИИ',
    cardBio: '«По данным редакции, держит чертей по постоянной регистрации. Справка о магии в розыске.»',
    introQuote: '«Приглашения были разосланы до вашего рождения. Вам не пришло, потому что идите нахуй.»',
    victoryQuote: '«Специальный гость удалился на перекур. Вопрос его магической профпригодности по-прежнему хуй пойми где.»',
    phase2Banner: 'ЧЕРТИ ИЗ ТИХОГО ОМУТА — ПО РЕШЕНИЮ КОМИССИИ',
    face: FACES.anekim,
    accent: '#46e09e',
    maxHp: 720,
    healCharges: 1,
    healPercent: 0.2,
    healLabel: 'АНЕКИМ: ДВОЙНОЙ ЛАТТЕ НА ОВСЯНОМ (+HP)',
    moveSpeed: 4.5,
    moveSpeedP2: 5.8,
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
      {type:'volley',name:'Старшие арканы',spriteKind:'tarot',telegraph:0.95,recovery:.64,
        damage:14,color:[1,.78,.28],count:9,countP2:10,speed:10.4,spreadRad:.27,stagger:.055},
      {type:'volley',name:'Перевёрнутый расклад',spriteKind:'tarot',telegraph:1.05,recovery:.78,
        damage:17,color:[.82,.38,1],count:5,countP2:6,speed:11.4,spreadRad:.31,returns:true},
    ],
    attacks: [
      {
        type: 'dash',
        name: 'Эспрессо-дэш',
        aesthetic: 'espresso',
        telegraph: 0.62,
        recovery: 0.48,
        damage: 16,
        color: [0.95, 0.32, 0.16],
        speed: 25.0,
        duration: 0.4,
        leaveGhosts: true,
      },
      {
        type: 'volley',
        name: 'Люксовый контуринг',
        telegraph: 0.72,
        recovery: 0.54,
        damage: 13,
        color: [1.0, 0.44, 0.71],
        count: 5,
        countP2: 7,
        spreadRad: 0.26,
        speed: 11.0,
        spriteKind: 'powderOrb',
        stagger: 0.055,
      },
      {
        type: 'meleeCombo',
        name: 'Зеркальное комбо',
        telegraph: 0.6,
        recovery: 0.55,
        damage: 12,
        color: [0.55, 0.96, 0.86],
        hits: 3,
        range: 4.4,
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
    face: FACES.gognitogFaces,
    accent: '#f0b84e',
    maxHp: 980,
    healCharges: 2,
    healPercent: 0.18,
    healLabel: 'ГОГНИТОГ: ЛОЖКА ОЛИВЬЕ (+HP)',
    moveSpeed: 3.7,
    moveSpeedP2: 6.0,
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
        telegraphTrack: 0.52,
        telegraphLock: 0.52,
        duration: 1.05,
        recovery: 0.64,
        damage: 11,
        color: [1.0, 0.42, 0.14],
        sweepRad: 0.78,
        width: 1.5,
      },
      {
        type: 'hazardZones',
        name: 'Майонезный потоп',
        telegraph: 0.72,
        recovery: 0.55,
        damage: 10,
        color: [0.98, 0.92, 0.66],
        shape: 'mayo',
        count: 4,
        radius: 2.35,
        duration: 4.3,
      },
      {
        type: 'radialWave',
        name: 'Коллективные вибрации',
        telegraph: 0.82,
        recovery: 0.62,
        damage: 16,
        color: [1.0, 0.62, 0.22],
        rings: 2,
        speed: 9.4,
        maxRadius: 12.6,
      },
      {
        type: 'volley',
        name: 'Благотворительность',
        telegraph: 0.7,
        recovery: 0.52,
        damage: 13,
        color: [1.0, 0.52, 0.1],
        count: 5,
        countP2: 8,
        spreadRad: 0.24,
        speed: 11.0,
        spriteKind: 'tangerine',
        rain: true,
      },
    ],
  },
  {
    id: 'esya',
    secret: true,
    name: 'ЕСЯ',
    title: 'ЕСЯ — СЕКРЕТНЫЙ АДЕПТ JUICY COUTURE',
    phase2Title: 'ЕСЯ — ЛЮКСОВО НАСРАНО',
    face: FACES.esya,
    hasMadp1g: true,
    summonBanner: 'MADP1G — ГЛАВНЫЙ ХЕДЛАЙНЕР КЛУБА!',
    accent: '#ef65b2',
    cardBio: '«Секретный резидент. Дресс-код: гламур. Дарквейв запрещён.»',
    introQuote: '«Ненавижу дарквейв!»',
    victoryQuote: '«Гламурно поебать, люксово насрано.»',
    phase2Banner: 'ГЛАМУРНО ПОЕБАТЬ ЛЮКСОВО НАСРАНО!',
    maxHp: 760,
    moveSpeed: 4.4,
    moveSpeedP2: 5.6,
    scale: 1.0,
    headSize: 2.22,
    headOffsetY: 3.72,
    body: {
      outfit: 'esya', torsoWidth: 54, torsoHeight: 92, limbLength: 53, limbWidth: 15,
      primary: '#171417', secondary: '#292529', accent: '#ef65b2', trim: '#d3ac67', skin: '#e5c1a8',
    },
    attacks: [
      { type: 'volley', name: 'Ненавижу дарквейв', telegraph: 0.72, recovery: 0.62,
        damage: 14, color: [1, 0.25, 0.65], count: 4, countP2: 7, spreadRad: 0.24,
        speed: 10.8, spriteKind: 'juicyBag', stagger: 0.08 },
      { type: 'meleeCombo', name: 'Гламурно поебать', telegraph: 0.68, recovery: 0.64,
        damage: 13, color: [1, 0.34, 0.76], hits: 3, range: 4.0 },
    ],
    finale: [
      { type: 'volley', name: 'Возврат люкса', telegraph: 0.85, recovery: 0.66,
        damage: 15, color: [1, 0.45, 0.75], count: 5, countP2: 7, spreadRad: 0.26,
        speed: 12, spriteKind: 'juicyBag', stagger: 0.07, returns: true },
      { type: 'meleeCombo', name: 'Люксово насрано', telegraph: 0.54, recovery: 0.58,
        damage: 15, color: [1, 0.28, 0.65], hits: 3, range: 4.5 },
    ],
  },
  {
    id: 'nastasya',
    secret: true,
    name: 'НАСТАСЬЯ',
    title: 'НАСТАСЬЯ — DOOM DOPE WITCH',
    phase2Title: 'НАСТАСЬЯ — ABYSSAL DRONE',
    face: FACES.nastasya,
    accent: '#9eabbc',
    cardBio: '«Секретная резидентка. Ведьма затонувших частот.»',
    introQuote: '«Всё, что тонет, однажды возвращается.»',
    victoryQuote: '«Тишина громче любого дроуна.»',
    phase2Banner: 'ABYSSAL DRONE — ГЛУБИНА ПРОСЫПАЕТСЯ',
    maxHp: 820,
    moveSpeed: 3.2,
    moveSpeedP2: 4.65,
    scale: 1.0,
    headSize: 1.92,
    headOffsetY: 3.72,
    body: { outfit: 'nastasya', torsoWidth: 49, torsoHeight: 88, limbLength: 53, limbWidth: 13,
      primary: '#14151a', secondary: '#26282d', accent: '#a4b3c2', trim: '#666e75', skin: '#d3b8a7' },
    attacks: [
      { type: 'radialWave', name: 'DOOM DRONE', telegraph: 1.05, recovery: .72,
        damage: 15, color: [.46,.62,.78], rings: 2, speed: 8.6, maxRadius: 13.2 },
      { type: 'hazardZones', name: 'Чёрный прилив', telegraph: .85, recovery: .72,
        damage: 12, color: [.37,.44,.62], shape: 'circle', count: 4, radius: 2.5, duration: 4.2, slowFactor: .68 },
      { type: 'crescentWave', name: 'Ритуал ржавчины', telegraph: .74, recovery: .68,
        damage: 14, color: [.72,.79,.91], waves: 3, spreadRad: .38, speed: 9.2, width: 3.1 },
      { type: 'meleeCombo', name: 'Ведьмин транс', telegraph: .62, recovery: .64,
        damage: 12, color: [.53,.62,.78], hits: 3, range: 3.9 },
    ],
    finale: [
      { type: 'radialWave', name: 'ABYSSAL DRONE', telegraph: .84, recovery: .70,
        damage: 18, color: [.69,.77,1], rings: 3, speed: 10.1, maxRadius: 14.4 },
      { type: 'beam', name: 'Сигнал с глубины', telegraphTrack: .8, telegraphLock: .45, duration: 1.3,
        recovery: .7, damage: 16, color: [.48,.65,1], sweepRad: .62, width: 2.0 },
      { type: 'hazardZones', name: 'Чёрная вода', telegraph: .66, recovery: .64,
        damage: 14, color: [.27,.38,.55], shape: 'circle', count: 5, radius: 2.6, duration: 5.2, slowFactor: .65 },
    ],
  },
  {
    id:'gelya', secret: true, name:'ГЕЛЯ', title:'ГЕЛЯ — SOLARPUNK GIRL', phase2Title:'ГЕЛЯ — ДОЧЬ ЯРИЛЫ',
    face:assetPath('assets/secret/gel/heads.webp'), accent:'#ffcf56',
    maxHp:780, moveSpeed:3.8, moveSpeedP2:4.7, scale:0.94, headSize:1.55, headOffsetY:3.8,
    introQuote:'«Я ♥ Онегу. А ты готов к солнечному удару?»',
    cardBio:'Секретная резидентка Белого моря. Солнечная энергия, криперы и Tumblr.',
    victoryQuote:'«Онега пережила ещё один солнечный день.»', phase2Banner:'ЯРИЛО, ВСТАВАЙ!',
    body:{outfit:'street',torsoWidth:52,torsoHeight:96,limbLength:56,limbWidth:16,primary:'#141416',secondary:'#222328',accent:'#ffd35e',trim:'#f9edb8',skin:'#e8c4aa'},
    attacks:[
      {type:'beam',name:'СОЛНЕЧНЫЙ ЛУЧ',telegraphTrack:.72,telegraphLock:.44,duration:.85,recovery:.85,damage:14,color:[1,.8,.2],sweepRad:.4,width:1.7},
      {type:'volley',name:'КРИПЕРОАТАКА: TUMBLR ERA',telegraph:1.25,recovery:.9,damage:13,color:[.9,.45,1],count:2,countP2:2,spreadRad:.64,speed:5.7,spriteKind:'creeper',stagger:.26},
      {type:'solarStrike',name:'ЯРИЛО — СОЛНЦЕ СМОТРИТ НА ТЕБЯ',telegraph:1.6,recovery:1.15,damage:15,color:[1,.82,.16],radius:2.55,duration:1.04},
      {type:'radialWave',name:'СОЛНЕЧНАЯ ВСПЫШКА',telegraph:1.1,recovery:.8,damage:15,color:[1,.88,.25],rings:1,speed:9,maxRadius:10},
    ],
    finale:[
      {type:'solarStrike',name:'ЯРИЛО — БЕЛЫЕ НОЧИ',telegraph:1.25,recovery:.85,damage:18,color:[1,.9,.35],radius:2.9,duration:1.25},
      {type:'volley',name:'КРИПЕРОАТАКА: TUMBLR ERA',telegraph:1.0,recovery:.72,damage:15,color:[.9,.45,1],count:2,countP2:2,spreadRad:.8,speed:6.5,spriteKind:'creeper',stagger:.22},
      {type:'beam',name:'ПОЛЯРНЫЙ СОЛНЕЧНЫЙ ЛУЧ',telegraphTrack:.6,telegraphLock:.4,duration:1.0,recovery:.8,damage:16,color:[1,.88,.22],sweepRad:.75,width:1.8}
    ],
  },
  {
    id:'li', secret: true, name:'LI', title:'LI — TURBOTRANCE', phase2Title:'LI — PETROLEUM BLUE',
    face:assetPath('assets/secret/li/heads.webp'), accent:'#ff4688',
    maxHp:850, moveSpeed:4.2, moveSpeedP2:5.6, scale:.96, headSize:1.55, headOffsetY:3.9,
    introQuote:'«Это не танцпол для слабонервных. Добро пожаловать в TURBOTRANCE.»',
    cardBio:'Секретная резидентка панк-клуба. Вторая фаза — синие волосы и ускоренный ритм.',
    victoryQuote:'«Рейв окончен.»', phase2Banner:'TURBOTRANCE — BLUE SHIFT',
    body:{outfit:'street',torsoWidth:52,torsoHeight:96,limbLength:56,limbWidth:16,primary:'#151419',secondary:'#23222a',accent:'#ff4688',trim:'#dbcbdc',skin:'#e8c4aa'},
    attacks:[
      {type:'dash',name:'TURBO DASH',telegraph:.8,recovery:.65,damage:16,color:[1,.22,.46],speed:13,duration:.65},
      {type:'radialWave',name:'BASS DROP',telegraph:.95,recovery:.75,damage:15,color:[.9,.2,.65],rings:2,speed:9,maxRadius:13},
      {type:'meleeCombo',name:'MOSH PIT',telegraph:.65,recovery:.7,damage:12,color:[1,.45,.65],hits:3,range:4.4},
      {type:'beam',name:'ACID TRANCE',telegraphTrack:.7,telegraphLock:.45,duration:.8,recovery:.8,damage:12,color:[.48,.65,1],sweepRad:.65,width:1.4}
    ],
    finale:[
      {type:'dash',name:'BLUE SHIFT',telegraph:.72,recovery:.58,damage:18,color:[.18,.7,1],speed:17,duration:.7,leaveGhosts:true},
      {type:'radialWave',name:'DOUBLE DROP',telegraph:.8,recovery:.7,damage:17,color:[.22,.75,1],rings:2,speed:11,maxRadius:14},
      {type:'meleeCombo',name:'TURBO MOSH',telegraph:.58,recovery:.62,damage:14,color:[.3,.65,1],hits:3,range:4.8}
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


