export type MercyKind = 'microloan' | 'tangerine' | 'olivier';

export interface MercyOption {
  id: MercyKind;
  label: string;
  desc: string;
  stamp: string;
}

export const MERCY_OPTIONS: readonly MercyOption[] = [
  {
    id: 'microloan',
    label: 'Оформить микрозайм',
    desc: '+60% урона и +3 Оливье',
    stamp: 'ВЗЯЛ МИКРОЗАЙМ У ГОГНИТОГ',
  },
  {
    id: 'tangerine',
    label: 'Поклясться на мандарине',
    desc: 'Пропуск фазы (−45% HP босса)',
    stamp: 'КЛЯТВА НА МАНДАРИНЕ',
  },
  {
    id: 'olivier',
    label: 'Скинуться на оливье',
    desc: '×1.6 HP, 9 Оливье, −30% урона',
    stamp: 'СКИНУЛСЯ НА ОЛИВЬЕ',
  },
] as const;

export interface StageIntroCard {
  bossId: 'roma' | 'dasha' | 'anekim' | 'troakar' | 'gognitog';
  title: string;
  lines: string[];
}

export const STAGE_INTROS: readonly StageIntroCard[] = [
  {
    bossId: 'roma',
    title: 'ЭТАП I. ПРИХОЖАЯ',
    lines: [
      'Вы не внесены в списки NET NALA 2027.',
      'Попытка проникновения зафиксирована. Уровень вашей дерзости: критический.',
    ],
  },
  {
    bossId: 'dasha',
    title: 'ЭТАП II. ТРИКОТАЖНЫЙ КОРДОН',
    lines: [
      'Хозяин квартиры повержен. Данте обиделся и ушёл в соседнюю комнату.',
      'Пахнет мандаринами, альтернативной модой и свежей нитью.',
    ],
  },
  {
    bossId: 'anekim',
    title: 'ЭТАП III. КУРИЛКА ПРИ ИНСТИТУЦИИ',
    lines: [
      'Вы избежали перешивки организма.',
      'Впереди — зона повышенной постиронии и неоплаченного латте. Магический статус оппонента не подтверждён.',
    ],
  },
  {
    bossId: 'troakar',
    title: 'ЭТАП IV. ОТДЕЛ АВТОМАТИЗАЦИИ И БЕЗУМИЯ',
    lines: [
      'Анеким ушёл на перекур. Черти остались по месту прописки.',
      'Пространство распадается на 26 неравных ступеней. Из глубины доносится гул базы данных.',
    ],
  },
  {
    bossId: 'gognitog',
    title: 'ЭТАП V. ЗАЛ ДЕНДУРА / ГЛАВНЫЙ АТРИУМ NET NALA',
    lines: [
      'Корпоративный ужас преодолён. Все резиденты повержены.',
      'Над отражающим бассейном поднимается аромат оливье. Сам Культ выходит на фейсконтроль.',
    ],
  },
] as const;

export const PROGRESSION_ORDER = ['roma', 'dasha', 'anekim', 'troakar', 'gognitog'] as const;

export interface MuseumDeathCard {
  headline: string;
  placard: string;
  catalogId: string;
}

const DEATH_CARDS: readonly { headline: string; note: string }[] = [
  { headline: 'НЕ ПРОШЛИ ФЕЙСКОНТРОЛЬ', note: '«Причина: недостаточно вибраций»' },
  { headline: 'ДОСТУП ОТКЛОНЁН: НЕТ НАЛА', note: '«Оплата картой тоже не работает»' },
  { headline: 'ДЕПОРТИРОВАНЫ В ПВЗ OZON', note: '«Ваша ячейка пуста»' },
  { headline: 'ПРИГЛАШЕНИЕ АННУЛИРОВАНО', note: '«Оно и так не существовало»' },
  {
    headline: 'ПОГЛОЩЕНЫ ТУРБОСЛИЗЬЮ',
    note: '«Резиденция не несёт ответственности за испорченный пуховик»',
  },
  {
    headline: 'ОШИБКА 1С: НЕСАНКЦИОНИРОВАННЫЙ ГОСТЬ',
    note: '«Обратитесь к системному шаману»',
  },
];

export function pickMuseumDeath(
  _bossId: string,
  _levelId: string,
  visitorNo: number,
  deathCount: number,
): MuseumDeathCard {
  const idx = Math.floor(Math.random() * DEATH_CARDS.length);
  const picked = DEATH_CARDS[(idx + deathCount) % DEATH_CARDS.length];
  return {
    headline: picked.headline,
    placard: picked.note,
    catalogId: `NN-2027-${String(visitorNo).padStart(4, '0')}`,
  };
}

export interface TicketData {
  playerName: string;
  visitorNo: number;
  elapsedSec: number;
  totalDeaths: number;
  attempts: number;
  bossName: string;
  isFinalBoss: boolean;
  mercyStamps: string[];
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function computeTicketStatus(data: TicketData): string {
  if (data.mercyStamps.length > 0) return 'ДОПУЩЕН(А) ПО ПОБЛАЖКЕ';
  return 'ДОПУЩЕН(А) СИЛОЙ';
}

/**
 * Draws the official screenshot-ready "GOGNITOG HOUSE — NET NALA 2027" invitation pass.
 * Issued ONLY after defeating Gognitog (final boss).
 */
export function renderNetNalaTicket(
  canvas: HTMLCanvasElement,
  data: TicketData,
  sealImg?: HTMLImageElement | null,
): void {
  const W = 900;
  const H = 680;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#120d0a');
  bg.addColorStop(0.5, '#1d150f');
  bg.addColorStop(1, '#0b0806');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle parchment glow
  const glow = ctx.createRadialGradient(W * 0.45, H * 0.42, 40, W * 0.45, H * 0.42, 460);
  glow.addColorStop(0, 'rgba(213, 180, 112, 0.14)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Double gold borders
  ctx.strokeStyle = '#d5b470';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = 'rgba(213, 180, 112, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, 28, W - 56, H - 56);

  // Header band
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5e4be';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('GOGNITOG HOUSE — NET NALA 2027', W / 2, 84);
  ctx.fillStyle = '#d5b470';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('ОФИЦИАЛЬНОЕ ПРИГЛАШЕНИЕ №0001', W / 2, 116);

  const drawRule = (y: number) => {
    ctx.strokeStyle = '#d5b470';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(W - 56, y);
    ctx.stroke();
  };
  drawRule(138);

  // Key-value table (left side)
  ctx.textAlign = 'left';
  const cleanName = (data.playerName || '').trim().toUpperCase();
  const guestVal =
    cleanName && cleanName !== 'БЕЗЫМЯННЫЙ'
      ? `НЕЗВАНЫЙ · ${cleanName.slice(0, 16)}`
      : 'НЕЗВАНЫЙ (ПОДТВЕРЖДЁН)';
  const rows: Array<[string, string]> = [
    ['СТАТУС:', computeTicketStatus(data)],
    ['ГОСТЬ:', guestVal],
    ['МЕСТО:', 'КВАРТИРА РОМЫ / ЗАЛ ДЕНДУРА'],
    ['ДРЕСС-КОД:', 'НЕТ НАЛА'],
    ['ВРЕМЯ БОЯ:', formatTime(data.elapsedSec)],
    ['ПОПЫТОК:', String(Math.max(1, data.attempts))],
  ];

  let ry = 180;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#b79c68';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(k, 64, ry);
    ctx.fillStyle = k === 'СТАТУС:' && data.mercyStamps.length === 0 ? '#7de69b' : '#f4e7ca';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(v, 220, ry, 420);
    ry += 34;
  }

  // Right seal: [ ПЕЧАТЬ: ГОГНИТОГ ОДОБРЯЕТ ]
  const sx = 730;
  const sy = 258;
  const sr = 86;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(130, 22, 22, 0.34)';
  ctx.beginPath();
  ctx.arc(0, 0, sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e6c373';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, sr - 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (sealImg && sealImg.complete && sealImg.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -10, 40, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sealImg, -40, -50, 80, 80);
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('ПЕЧАТЬ:', 0, 44);
  ctx.fillText('ГОГНИТОГ ОДОБРЯЕТ', 0, 59);
  ctx.restore();

  drawRule(390);

  // Warning & status checklist
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd485';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('ВНИМАНИЕ!', 64, 424);
  ctx.fillStyle = '#efe5ce';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('НАСТОЯЩИЙ ПРОПУСК ДЕЙСТВИТЕЛЕН ДО 31.12.2026 23:59.', 64, 448);

  ctx.fillStyle = '#c8b080';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('ПО СОСТОЯНИЮ НА СЕЙЧАС:', 64, 488);

  ctx.fillStyle = '#efe5ce';
  ctx.font = '16px Georgia, serif';
  const bullets = [
    '• КУРАНТЫ ПРОБИЛИ',
    '• ОЛИВЬЕ ДОЕЛИ',
    '• МАНДАРИНЫ ЗАКОНЧИЛИСЬ',
    '• ДАНТЕ СПИТ',
  ];
  bullets.forEach((line, i) => {
    const bx = i < 2 ? 64 : 360;
    const by = 518 + (i % 2) * 26;
    ctx.fillText(line, bx, by);
  });

  drawRule(568);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#efe5ce';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('ПРИГЛАШЕНИЯ БЫЛИ РАЗОСЛАНЫ ДО ВАШЕГО РОЖДЕНИЯ.', W / 2, 598);
  ctx.fillStyle = '#f6d57f';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('С НОВЫМ 2027 ГОДОМ.', W / 2, 624);

  // Pre-midnight micro-feature
  if (Date.now() < new Date('2027-01-01T00:00:00').getTime()) {
    ctx.fillStyle = 'rgba(205, 184, 145, 0.78)';
    ctx.font = 'italic 11.5px system-ui, sans-serif';
    ctx.fillText(
      'P.S. Даже если сейчас ещё не 2027-й — всё равно не приходите, мест в квартире нет.',
      W / 2,
      646,
    );
  }

  // Shameful mercy stamp overlay if used
  if (data.mercyStamps.length > 0) {
    const label = data.mercyStamps[data.mercyStamps.length - 1];
    ctx.save();
    ctx.translate(450, 290);
    ctx.rotate(-0.18);
    ctx.fillStyle = 'rgba(135, 18, 18, 0.22)';
    ctx.strokeStyle = '#ff4b4b';
    ctx.lineWidth = 4;
    ctx.fillRect(-250, -34, 500, 68);
    ctx.strokeRect(-250, -34, 500, 68);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ПОЗОРНАЯ ПОБЛАЖКА КУРАТОРА', 0, -8);
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(label, 0, 18);
    ctx.restore();
  }
}
