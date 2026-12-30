import type { BossDefinition } from '../config/bosses';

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
  bossId: BossDefinition['id'];
  title: string;
  lines: string[];
}

export const STAGE_INTROS: readonly StageIntroCard[] = [
  {
    bossId: 'roma',
    title: 'ЭТАП I — ПРИХОЖАЯ НА УДЕЛЬНОЙ',
    lines: [
      '«Гражданин(ка), ваше имя отсутствует в ведомости NET NALA 2027. Немедленно покиньте помещение, либо приготовьтесь получать пизды.»',
    ],
  },
  {
    bossId: 'dasha',
    title: 'ЭТАП II — ТРИКОТАЖНЫЙ КОРДОН',
    lines: [
      '«Собственник квартиры устранён. Данте подал жалобу в профсоюз. Впереди производственный цех.»',
    ],
  },
  {
    bossId: 'anekim',
    title: 'ЭТАП III — КУРИЛКА ПРИ ИНСТИТУЦИИ',
    lines: [
      '«Пошив отменён. Вы входите в зону неоплаченного кофе. Будьте бдительны, там один хуй без справки.»',
    ],
  },
  {
    bossId: 'troakar',
    title: 'ЭТАП IV — ОТДЕЛ АВТОМАТИЗАЦИИ',
    lines: [
      '«Специальный гость отбыл курить. Далее фиксируются спектральные разломы и нелицензионная отчётность. За сохранность психики администрация не отвечает, блять.»',
    ],
  },
  {
    bossId: 'gognitog',
    title: 'ЭТАП V — ГЛАВНЫЙ АТРИУМ NET NALA / ЗАЛ ДЕНДУРА',
    lines: [
      '«Весь личный состав резиденции выведен из строя. Таз оливье открыт. На личный приём выходит руководство.»',
    ],
  },
  { bossId: 'nastasya', title: 'СЕКРЕТНАЯ АРЕНА — ABYSSAL DOCK', lines: ['У берегов мёртвой гавани даже море не может заглушить дроун.'] },
  { bossId: 'esya', title: 'СЕКРЕТНАЯ АРЕНА — JUICY NIGHTCLUB', lines: ['«Дарквейв в зале запрещён. Проверьте содержимое сумочек. Берегитесь MADP1G.»'] },
  { bossId: 'gelya', title: 'СЕКРЕТНАЯ АРЕНА — ОНЕГА · БЕЛОЕ МОРЕ', lines: ['«Я ♥ Онегу. Солнце смотрит на тебя.»'] },
  { bossId: 'li', title: 'СЕКРЕТНАЯ АРЕНА — TURBOTRANCE · ПАНК-КЛУБ', lines: ['«Добро пожаловать в TURBOTRANCE. Следи за орками.»'] },
] as const;

export const PROGRESSION_ORDER: readonly BossDefinition['id'][] = ['roma', 'dasha', 'anekim', 'troakar', 'gognitog'] as const;

export interface MuseumDeathCard {
  headline: string;
  placard: string;
  catalogId: string;
}

const DEATH_CARDS: readonly { headline: string; note: string }[] = [
  { headline: 'В ДОПУСКЕ ОТКАЗАНО', note: '«Основание: вы проебали.»' },
  { headline: 'ДЕПОРТАЦИЯ В ПВЗ OZON', note: '«Заберите свою гордость в ячейке №0.»' },
  { headline: 'ОБРАЩЕНИЕ АННУЛИРОВАНО', note: '«Наличность отсутствует, лицо повреждено.»' },
  { headline: 'НАРУШЕНИЕ ПРОПУСКНОГО РЕЖИМА', note: '«Просьба не размазывать турбослизь по паркету.»' },
  { headline: 'ОШИБКА 1С: НЕСОГЛАСОВАННЫЙ ГОСТЬ', note: '«Повторите попытку, блять.»' },
  { headline: 'ВЫ НЕ ПРОШЛИ ФЕЙСКОНТРОЛЬ', note: '«Комиссия единогласно постановила: нахуй.»' },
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
  if (data.mercyStamps.length > 0) return 'ПО ПОБЛАЖКЕ КУРАТОРА';
  return 'ФИЗИЧЕСКОЕ УСТРАНЕНИЕ РЕДАКЦИИ';
}

/**
 * Draws the official screenshot-ready "GOGNITOG HOUSE — NET NALA 2027" pass.
 * Issued ONLY after defeating all 5 bosses (final boss Gognitog).
 */
export function renderNetNalaTicket(
  canvas: HTMLCanvasElement,
  data: TicketData,
  sealImg?: HTMLImageElement | null,
): void {
  const W = 900;
  const H = 640;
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
  ctx.fillText('ИМЕННОЙ ПРОПУСК №0001 (ПО ПРИНУЖДЕНИЮ)', W / 2, 118);

  const drawRule = (y: number) => {
    ctx.strokeStyle = '#d5b470';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(W - 56, y);
    ctx.stroke();
  };
  drawRule(140);

  // Key-value table (left side)
  ctx.textAlign = 'left';
  const cleanName = (data.playerName || 'БЕЗЫМЯННЫЙ').trim().toUpperCase().slice(0, 22);
  const rows: Array<[string, string]> = [
    ['ПРЕДЪЯВИТЕЛЬ:', cleanName || 'БЕЗЫМЯННЫЙ'],
    ['ОСНОВАНИЕ:', computeTicketStatus(data)],
    ['МЕСТО:', 'КВАРТИРА РОМЫ / ЗАЛ ДЕНДУРА'],
    ['БЮДЖЕТ:', 'НЕТ НАЛА'],
    ['ВРЕМЯ ЗАЧИСТКИ:', formatTime(data.elapsedSec)],
    ['СМЕРТЕЙ:', String(data.totalDeaths)],
  ];

  let ry = 188;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#b79c68';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(k, 64, ry);
    ctx.fillStyle = k === 'ОСНОВАНИЕ:' && data.mercyStamps.length === 0 ? '#7de69b' : '#f4e7ca';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(v, 240, ry, 385);
    ry += 36;
  }

  // Right seal: [ ПЕЧАТЬ: УТВЕРЖДЕНО ЗАДНИМ ЧИСЛОМ ]
  const sx = 730;
  const sy = 274;
  const sr = 92;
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
    ctx.arc(0, -14, 38, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sealImg, -38, -52, 76, 76);
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 10.5px system-ui, sans-serif';
  ctx.fillText('ПЕЧАТЬ:', 0, 38);
  ctx.fillText('УТВЕРЖДЕНО', 0, 52);
  ctx.fillText('ЗАДНИМ ЧИСЛОМ', 0, 66);
  ctx.restore();

  drawRule(410);

  // Official notice
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd485';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('ОФИЦИАЛЬНОЕ УВЕДОМЛЕНИЕ:', W / 2, 446);
  ctx.fillStyle = '#efe5ce';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('ПРОПУСК ДЕЙСТВИТЕЛЕН ДО 31.12.2026 23:59.', W / 2, 474);

  ctx.fillStyle = '#efe5ce';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('ПРИГЛАШЕНИЯ БЫЛИ РАЗОСЛАНЫ', W / 2, 524);
  ctx.fillText('ДО ВАШЕГО РОЖДЕНИЯ.', W / 2, 548);
  ctx.fillStyle = '#f6d57f';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('С НОВЫМ 2027 ГОДОМ.', W / 2, 580);

  if (Date.now() < new Date('2027-01-01T00:00:00').getTime()) {
    ctx.fillStyle = 'rgba(205, 184, 145, 0.78)';
    ctx.font = 'italic 11.5px system-ui, sans-serif';
    ctx.fillText(
      'P.S. Приходите, всех ждём!! (надо согласовать)',
      W / 2,
      604,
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
