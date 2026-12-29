import { DynamicTexture, Scene } from '@babylonjs/core';

function safeRoundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rOuter: number,
  rInner: number,
  fill: string,
  stroke = '#0d0c10',
  lw = 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export function drawStarbucksCup(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('an_starbucks_cup', { width: 256, height: 256 }, scene, false);
  tex.hasAlpha = true;
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, 256, 256);

  c.save();
  c.translate(128, 134);
  c.rotate((-12 * Math.PI) / 180);

  // Cup body (tall tapered white paper cup)
  c.beginPath();
  c.moveTo(-54, -76);
  c.lineTo(54, -76);
  c.lineTo(38, 96);
  c.lineTo(-38, 96);
  c.closePath();
  c.fillStyle = '#f8f5ef';
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = '#121014';
  c.stroke();

  // Subtle shadow edge
  c.fillStyle = 'rgba(20, 16, 24, 0.1)';
  c.beginPath();
  c.moveTo(22, -76);
  c.lineTo(54, -76);
  c.lineTo(38, 96);
  c.lineTo(14, 96);
  c.closePath();
  c.fill();

  // Kraft sleeve
  c.beginPath();
  c.moveTo(-49, -22);
  c.lineTo(49, -22);
  c.lineTo(43, 52);
  c.lineTo(-43, 52);
  c.closePath();
  c.fillStyle = '#c89b6e';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#121014';
  c.stroke();

  // Iconic #00704A green circular emblem with absurd gothic third-eye siren
  c.beginPath();
  c.arc(0, 14, 24, 0, Math.PI * 2);
  c.fillStyle = '#00704A';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#0f1612';
  c.stroke();

  c.beginPath();
  c.arc(0, 14, 18, 0, Math.PI * 2);
  c.strokeStyle = '#e8f5ee';
  c.lineWidth = 1.8;
  c.stroke();

  // Third eye + gothic crown spikes
  c.fillStyle = '#f4ede1';
  c.beginPath();
  c.moveTo(-12, 14);
  c.quadraticCurveTo(0, 3, 12, 14);
  c.quadraticCurveTo(0, 25, -12, 14);
  c.fill();
  c.fillStyle = '#101412';
  c.beginPath();
  c.arc(0, 14, 4.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ff6fb5';
  c.beginPath();
  c.arc(-1, 13, 1.5, 0, Math.PI * 2);
  c.fill();
  // tiny crown spikes
  c.strokeStyle = '#f4ede1';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-6, 3);
  c.lineTo(-8, -3);
  c.moveTo(0, 2);
  c.lineTo(0, -5);
  c.moveTo(6, 3);
  c.lineTo(8, -3);
  c.stroke();

  // Handwritten marker label & checkboxes on cup
  c.fillStyle = '#18141c';
  c.textAlign = 'center';
  c.font = 'bold 15px Georgia, serif';
  c.fillText('АНЕКИМ', 0, -48);
  c.textAlign = 'left';
  c.font = 'bold 9.5px monospace';
  c.fillText('☑ Venti', -38, -32);
  c.fillText('☑ No Cash', -33, 66);
  c.fillText('☑ Extra Ego', -32, 80);

  // Embossed lid
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#121014';
  c.lineWidth = 4.5;
  c.beginPath();
  safeRoundRect(c, -62, -92, 124, 18, 6);
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(-48, -92);
  c.lineTo(-42, -108);
  c.lineTo(42, -108);
  c.lineTo(48, -92);
  c.closePath();
  c.fill();
  c.stroke();

  c.restore();
  tex.update(true);
  return tex;
}

export function drawEspressoSplash(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('an_espresso_splash', { width: 256, height: 128 }, scene, false);
  tex.hasAlpha = true;
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, 256, 128);

  // Dark espresso angular spikes
  c.fillStyle = '#2d1810';
  c.strokeStyle = '#0e0705';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(8, 64);
  c.lineTo(54, 42);
  c.lineTo(42, 22);
  c.lineTo(106, 44);
  c.lineTo(138, 12);
  c.lineTo(164, 40);
  c.lineTo(246, 30);
  c.lineTo(214, 64);
  c.lineTo(248, 98);
  c.lineTo(156, 86);
  c.lineTo(124, 114);
  c.lineTo(94, 82);
  c.lineTo(26, 98);
  c.lineTo(58, 72);
  c.closePath();
  c.fill();
  c.stroke();

  // White crema / foam streaks
  c.fillStyle = '#f4ede1';
  c.beginPath();
  c.moveTo(46, 62);
  c.lineTo(128, 48);
  c.lineTo(118, 58);
  c.lineTo(204, 52);
  c.lineTo(130, 68);
  c.lineTo(168, 78);
  c.lineTo(76, 74);
  c.closePath();
  c.fill();

  // Speed/motion lines
  c.strokeStyle = '#d8b48a';
  c.lineWidth = 3.5;
  for (const [x1, y1, x2, y2] of [
    [16, 18, 96, 18],
    [40, 108, 112, 108],
    [182, 16, 240, 16],
    [172, 112, 236, 112],
  ]) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }

  tex.update(true);
  return tex;
}

export function drawDashArrow(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('an_dash_arrow', { width: 256, height: 128 }, scene, false);
  tex.hasAlpha = true;
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, 256, 128);

  // Outer AutoCAD guide rails
  c.strokeStyle = 'rgba(255, 118, 52, 0.85)';
  c.lineWidth = 3;
  c.setLineDash([12, 8]);
  c.beginPath();
  c.moveTo(12, 22);
  c.lineTo(192, 22);
  c.moveTo(12, 106);
  c.lineTo(192, 106);
  c.stroke();
  c.setLineDash([]);

  // Architectural dimension ticks
  c.strokeStyle = '#ffd27a';
  c.lineWidth = 3.5;
  for (const tx of [20, 66, 112, 158]) {
    c.beginPath();
    c.moveTo(tx, 14);
    c.lineTo(tx, 34);
    c.moveTo(tx, 94);
    c.lineTo(tx, 114);
    c.stroke();
  }

  // Sharp gothic dashed spine
  c.strokeStyle = '#ff3b2f';
  c.lineWidth = 8;
  c.setLineDash([18, 10]);
  c.beginPath();
  c.moveTo(14, 64);
  c.lineTo(196, 64);
  c.stroke();
  c.setLineDash([]);

  // Sharp crimson/orange gothic arrowhead
  c.fillStyle = '#ff3b2f';
  c.strokeStyle = '#ffe29a';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(246, 64);
  c.lineTo(164, 14);
  c.lineTo(188, 64);
  c.lineTo(164, 114);
  c.closePath();
  c.fill();
  c.stroke();

  tex.update(true);
  return tex;
}

export function drawMakeupBrush(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('an_makeup_brush', { width: 256, height: 256 }, scene, false);
  tex.hasAlpha = true;
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, 256, 256);

  c.save();
  c.translate(128, 132);
  c.rotate((-24 * Math.PI) / 180);

  // Lacquered black handle
  c.fillStyle = '#141218';
  c.strokeStyle = '#08070a';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-14, 12);
  c.lineTo(14, 12);
  c.lineTo(9, 112);
  c.lineTo(-9, 112);
  c.closePath();
  c.fill();
  c.stroke();

  // Gloss highlight on handle
  c.fillStyle = 'rgba(255, 255, 255, 0.24)';
  c.fillRect(-8, 18, 5, 86);

  // Gold ferrule #E6C27A
  c.fillStyle = '#E6C27A';
  c.strokeStyle = '#3a2b10';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(-26, -34);
  c.lineTo(26, -34);
  c.lineTo(16, 14);
  c.lineTo(-16, 14);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#fff0be';
  c.fillRect(-16, -28, 7, 36);

  // Fluffy geometric bristles with pink-cream powder gradient
  const grad = c.createLinearGradient(0, -118, 0, -32);
  grad.addColorStop(0, '#ff6fb5');
  grad.addColorStop(0.55, '#f4ede1');
  grad.addColorStop(1, '#4c3e45');
  c.fillStyle = grad;
  c.strokeStyle = '#121014';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(-28, -34);
  c.lineTo(-60, -78);
  c.lineTo(-34, -108);
  c.lineTo(0, -120);
  c.lineTo(34, -108);
  c.lineTo(60, -78);
  c.lineTo(28, -34);
  c.closePath();
  c.fill();
  c.stroke();

  // Powder sparkle accents
  drawFourPointStar(c, -44, -98, 14, 4, '#E6C27A', '#121014', 2);
  drawFourPointStar(c, 42, -90, 12, 3.5, '#FF6FB5', '#121014', 2);
  drawFourPointStar(c, 6, -116, 10, 3, '#F4EDE1', '#121014', 2);

  c.restore();
  tex.update(true);
  return tex;
}

export function drawPowderOrb(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('an_powder_orb', { width: 128, height: 128 }, scene, false);
  tex.hasAlpha = true;
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, 128, 128);

  // Outer pink/gold halo ring
  const grad = c.createRadialGradient(54, 48, 8, 64, 64, 48);
  grad.addColorStop(0, '#F4EDE1');
  grad.addColorStop(0.45, '#FF6FB5');
  grad.addColorStop(1, '#E6C27A');
  c.beginPath();
  c.arc(64, 64, 42, 0, Math.PI * 2);
  c.fillStyle = grad;
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = '#0d0b10';
  c.stroke();

  // Inner compact gloss arc
  c.beginPath();
  c.arc(64, 64, 30, Math.PI * 1.1, Math.PI * 1.85);
  c.strokeStyle = '#F4EDE1';
  c.lineWidth = 5;
  c.stroke();

  // Sharp 4-point star sparkles
  drawFourPointStar(c, 46, 46, 16, 4.5, '#F4EDE1', '#0d0b10', 2);
  drawFourPointStar(c, 86, 42, 13, 3.5, '#E6C27A', '#0d0b10', 2);
  drawFourPointStar(c, 82, 86, 12, 3.2, '#FF6FB5', '#0d0b10', 2);

  tex.update(true);
  return tex;
}

/**
 * Generates a 512x512 fullscreen transparent-center glamour frame data URL
 * (dripping black mascara, sharp corner lashes, pink sparkles, gold border).
 */
export function buildGlamourFrameDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  if (!c) return '';

  c.clearRect(0, 0, 512, 512);

  // Thin gold glossy magazine border
  c.strokeStyle = '#E6C27A';
  c.lineWidth = 6;
  c.strokeRect(10, 10, 492, 492);
  c.strokeStyle = 'rgba(255, 111, 181, 0.72)';
  c.lineWidth = 2;
  c.strokeRect(20, 20, 472, 472);

  // Dripping black mascara from top edge
  c.fillStyle = '#09070b';
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(512, 0);
  c.lineTo(512, 30);
  const drips: Array<[number, number, number]> = [
    [470, 86, 12],
    [418, 48, 10],
    [360, 112, 14],
    [298, 52, 9],
    [248, 76, 11],
    [186, 124, 15],
    [122, 62, 11],
    [68, 98, 13],
  ];
  for (const [dx, depth, w] of drips) {
    c.lineTo(dx + w, 24);
    c.quadraticCurveTo(dx + w * 0.5, depth + 16, dx, depth);
    c.quadraticCurveTo(dx - w * 0.5, depth + 16, dx - w, 24);
  }
  c.lineTo(0, 30);
  c.closePath();
  c.fill();

  // Sharp vector eyelashes in top-left and top-right corners
  const drawLashes = (mirror: boolean) => {
    c.save();
    if (mirror) {
      c.translate(512, 0);
      c.scale(-1, 1);
    }
    c.fillStyle = '#09070b';
    for (let i = 0; i < 5; i++) {
      const a = 0.25 + i * 0.24;
      c.beginPath();
      c.moveTo(16 + i * 18, 16);
      c.lineTo(16 + i * 18 + Math.cos(a) * (62 + i * 8), 16 + Math.sin(a) * (76 + i * 6));
      c.lineTo(30 + i * 18, 20);
      c.closePath();
      c.fill();
    }
    c.restore();
  };
  drawLashes(false);
  drawLashes(true);

  // Pink & gold sparkles around edges (center stays 100% clear)
  const stars: Array<[number, number, number, string]> = [
    [48, 160, 18, '#FF6FB5'],
    [464, 180, 20, '#E6C27A'],
    [52, 412, 22, '#E6C27A'],
    [458, 424, 18, '#FF6FB5'],
    [98, 468, 14, '#F4EDE1'],
    [414, 468, 16, '#FF6FB5'],
    [140, 54, 12, '#FF6FB5'],
    [382, 60, 14, '#E6C27A'],
  ];
  for (const [sx, sy, r, col] of stars) {
    drawFourPointStar(c, sx, sy, r, r * 0.28, col, '#0d0b10', 1.8);
  }

  return canvas.toDataURL('image/png');
}
