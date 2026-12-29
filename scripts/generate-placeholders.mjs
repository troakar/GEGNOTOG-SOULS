import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_ROOT = path.resolve(process.cwd(), 'public', 'assets');

// --- Minimal PNG encoder (RGBA, 8-bit) ---
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(w, h, pixels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// --- Simple drawing helpers ---
function makeCanvas(w, h) {
  const buf = Buffer.alloc(w * h * 4, 0);

  function blend(x, y, r, g, b, a = 1) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h || a <= 0) return;
    const idx = (iy * w + ix) * 4;
    const srcA = Math.max(0, Math.min(1, a));
    const dstA = buf[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
    buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
    buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
    buf[idx + 3] = Math.round(outA * 255);
  }

  function ellipse(cx, cy, rx, ry, col, a = 1, edgeSoft = 0) {
    const minX = Math.floor(cx - rx - edgeSoft - 1);
    const maxX = Math.ceil(cx + rx + edgeSoft + 1);
    const minY = Math.floor(cy - ry - edgeSoft - 1);
    const maxY = Math.ceil(cy + ry + edgeSoft + 1);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d <= 1) {
          const soft = edgeSoft > 0 ? Math.min(1, (1 - d) / (edgeSoft / Math.max(rx, ry))) : 1;
          blend(x, y, col[0], col[1], col[2], a * Math.max(0, Math.min(1, soft)));
        }
      }
    }
  }

  function rect(x0, y0, x1, y1, col, a = 1) {
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
        blend(x, y, col[0], col[1], col[2], a);
      }
    }
  }

  function poly(points, col, a = 1) {
    let minY = h, maxY = 0;
    for (const [, y] of points) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const xs = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
          xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i < xs.length; i += 2) {
        const sx = Math.floor(xs[i]);
        const ex = Math.ceil(xs[i + 1] ?? xs[i]);
        for (let x = sx; x <= ex; x++) {
          blend(x, y, col[0], col[1], col[2], a);
        }
      }
    }
  }

  function line(x1, y1, x2, y2, thickness, col, a = 1) {
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2);
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      ellipse(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, thickness, thickness, col, a);
    }
  }

  function save(relPath) {
    const full = path.join(OUT_ROOT, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, encodePNG(w, h, buf));
    console.log('Generated', relPath, `(${w}x${h})`);
  }

  return { w, h, buf, blend, ellipse, rect, poly, line, save };
}

// 1. player.png (128x128) - hooded knight with sword and crimson scarf
{
  const c = makeCanvas(128, 128);
  // Subtle aura behind knight
  c.ellipse(64, 68, 42, 50, [90, 110, 140], 0.16, 20);
  // Flowing crimson scarf
  c.poly([[42, 48], [16, 62], [24, 72], [50, 56]], [176, 42, 44], 0.95);
  c.poly([[46, 52], [26, 78], [36, 84], [54, 58]], [136, 28, 32], 0.95);
  // Cloak / cape
  c.poly([[42, 46], [86, 46], [96, 114], [34, 114]], [36, 42, 54], 1);
  c.poly([[46, 48], [82, 48], [88, 112], [40, 112]], [52, 60, 76], 1);
  // Boots
  c.rect(46, 106, 58, 121, [24, 24, 30], 1);
  c.rect(70, 106, 82, 121, [24, 24, 30], 1);
  // Armor chestplate
  c.poly([[46, 48], [82, 48], [78, 86], [50, 86]], [116, 126, 144], 1);
  c.poly([[52, 52], [76, 52], [72, 82], [56, 82]], [156, 166, 184], 1);
  // Belt + buckle
  c.rect(48, 80, 80, 87, [72, 46, 28], 1);
  c.rect(60, 79, 68, 88, [224, 182, 88], 1);
  // Helmet / hood
  c.ellipse(64, 33, 21, 23, [44, 50, 62], 1);
  c.ellipse(64, 34, 16, 17, [120, 132, 150], 1);
  // Visor slit
  c.rect(52, 31, 76, 39, [16, 18, 24], 1);
  // Glowing eyes
  c.ellipse(58, 35, 3, 2, [238, 210, 132], 1);
  c.ellipse(70, 35, 3, 2, [238, 210, 132], 1);
  // Shoulder pauldrons
  c.ellipse(42, 53, 12, 10, [142, 154, 170], 1);
  c.ellipse(86, 53, 12, 10, [142, 154, 170], 1);
  // Greatsword held on right side
  c.line(94, 72, 114, 16, 4, [215, 224, 238], 1);
  c.line(94, 72, 114, 16, 1.5, [255, 255, 255], 0.9);
  // Crossguard & hilt
  c.line(82, 68, 104, 76, 3.2, [216, 174, 80], 1);
  c.line(92, 74, 86, 92, 3, [68, 42, 26], 1);
  // Crimson neck wrap
  c.ellipse(64, 48, 17, 6, [186, 46, 46], 1);
  c.save('sprites/player.png');
}

// 2. boss_phase1.png (256x256) - imposing dark festive lord with golden crown & Olivier shield
{
  const c = makeCanvas(256, 256);
  // Dark crimson aura
  c.ellipse(128, 140, 108, 106, [130, 28, 24], 0.24, 34);
  // Heavy royal mantle/cape
  c.poly([[64, 78], [192, 78], [228, 234], [28, 234]], [64, 16, 22], 1);
  c.poly([[76, 86], [180, 86], [204, 230], [52, 230]], [112, 24, 30], 1);
  // Fur trim
  c.ellipse(128, 86, 66, 18, [224, 212, 186], 1);
  // Armored torso
  c.poly([[74, 92], [182, 92], [168, 198], [88, 198]], [56, 52, 58], 1);
  c.poly([[86, 102], [170, 102], [156, 190], [100, 190]], [84, 78, 82], 1);
  // Golden chest emblem (stylized salad bowl)
  c.ellipse(128, 138, 26, 18, [218, 174, 74], 1);
  c.ellipse(128, 134, 20, 10, [118, 162, 86], 1);
  c.ellipse(120, 132, 4, 4, [238, 144, 62], 1);
  c.ellipse(134, 135, 3.5, 3.5, [248, 244, 222], 1);
  // Massive pauldrons with orange/gold trim
  c.ellipse(66, 98, 26, 22, [96, 86, 78], 1);
  c.ellipse(66, 98, 18, 14, [202, 148, 52], 1);
  c.ellipse(190, 98, 26, 22, [96, 86, 78], 1);
  c.ellipse(190, 98, 18, 14, [202, 148, 52], 1);
  // Heavy boots
  c.rect(86, 202, 118, 244, [28, 24, 26], 1);
  c.rect(138, 202, 170, 244, [28, 24, 26], 1);
  // Head
  c.ellipse(128, 66, 30, 32, [42, 34, 34], 1);
  c.ellipse(128, 68, 24, 25, [76, 56, 50], 1);
  // Fierce beard
  c.poly([[102, 74], [154, 74], [142, 110], [114, 110]], [212, 206, 194], 1);
  // Glowing amber eyes
  c.ellipse(116, 62, 7, 4, [255, 164, 36], 1);
  c.ellipse(140, 62, 7, 4, [255, 164, 36], 1);
  c.ellipse(116, 62, 3, 2, [255, 246, 196], 1);
  c.ellipse(140, 62, 3, 2, [255, 246, 196], 1);
  // Golden crown
  c.poly([[96, 44], [104, 16], [118, 34], [128, 8], [138, 34], [152, 16], [160, 44]], [226, 178, 58], 1);
  c.ellipse(128, 26, 4, 4, [224, 52, 46], 1);
  // Giant fork-halberd staff
  c.line(208, 232, 222, 34, 5, [132, 122, 110], 1);
  c.line(222, 34, 222, 8, 3.5, [228, 232, 240], 1);
  c.line(211, 36, 208, 12, 3, [228, 232, 240], 1);
  c.line(233, 36, 236, 12, 3, [228, 232, 240], 1);
  c.line(209, 36, 235, 36, 4, [218, 170, 62], 1);
  c.save('sprites/boss_phase1.png');
}

// 3. boss_phase2_head.png (256x256) - floating ascended demonic head with fiery halo
{
  const c = makeCanvas(256, 256);
  // Outer fiery halo
  c.ellipse(128, 126, 114, 114, [242, 92, 24], 0.25, 36);
  c.ellipse(128, 126, 94, 94, [255, 164, 42], 0.35, 22);
  // Spiked solar crown ring
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x1 = 128 + Math.cos(a) * 66;
    const y1 = 126 + Math.sin(a) * 66;
    const x2 = 128 + Math.cos(a) * 116;
    const y2 = 126 + Math.sin(a) * 116;
    c.line(x1, y1, x2, y2, 7, [255, 128, 32], 0.9);
    c.line(x1, y1, x2, y2, 3, [255, 236, 128], 0.95);
  }
  // Floating head shape
  c.ellipse(128, 124, 68, 76, [186, 42, 26], 1);
  c.ellipse(128, 122, 60, 68, [96, 36, 32], 1);
  c.ellipse(128, 118, 52, 58, [142, 54, 42], 1);
  // Cheekbone ridges / sinister brow
  c.poly([[80, 96], [122, 114], [116, 126], [76, 108]], [46, 18, 18], 1);
  c.poly([[176, 96], [134, 114], [140, 126], [180, 108]], [46, 18, 18], 1);
  // Blazing eyes
  c.ellipse(104, 116, 16, 10, [255, 112, 22], 1);
  c.ellipse(152, 116, 16, 10, [255, 112, 22], 1);
  c.ellipse(104, 116, 10, 6, [255, 240, 120], 1);
  c.ellipse(152, 116, 10, 6, [255, 240, 120], 1);
  c.ellipse(104, 116, 4, 4, [255, 255, 255], 1);
  c.ellipse(152, 116, 4, 4, [255, 255, 255], 1);
  // Glowing maw
  c.poly([[96, 154], [160, 154], [148, 182], [108, 182]], [28, 6, 8], 1);
  c.ellipse(128, 168, 22, 9, [255, 134, 34], 0.9, 6);
  // Teeth
  for (let x = 104; x <= 152; x += 12) {
    c.poly([[x - 4, 154], [x + 4, 154], [x, 164]], [242, 232, 206], 1);
  }
  // Floating glowing crown
  c.poly([[88, 68], [100, 32], [116, 54], [128, 18], [140, 54], [156, 32], [168, 68]], [255, 204, 64], 1);
  c.ellipse(128, 42, 6, 6, [255, 64, 42], 1);
  c.save('sprites/boss_phase2_head.png');
}

// 4. tangerine.png (64x64) - bright orange tangerine with green leaf
{
  const c = makeCanvas(64, 64);
  c.ellipse(32, 34, 24, 22, [255, 118, 14], 1);
  c.ellipse(27, 29, 16, 14, [255, 164, 38], 0.85, 6);
  c.ellipse(23, 24, 6, 5, [255, 222, 128], 0.8, 3);
  // Dimples
  for (const [x, y] of [[38, 36], [42, 28], [26, 44], [35, 48], [46, 40]]) {
    c.ellipse(x, y, 1.5, 1.5, [202, 76, 10], 0.8);
  }
  // Stem & leaf
  c.line(32, 14, 32, 8, 2, [96, 64, 28], 1);
  c.poly([[32, 11], [48, 6], [44, 17], [32, 14]], [72, 168, 56], 1);
  c.save('sprites/tangerine.png');
}

// 5. olivier.png (64x64) - glowing bowl of Olivier salad (Estus flask analog)
{
  const c = makeCanvas(64, 64);
  // Golden healing aura
  c.ellipse(32, 32, 29, 29, [255, 206, 78], 0.28, 12);
  // Salad mound
  c.ellipse(32, 28, 22, 14, [242, 236, 206], 1);
  // Peas, carrots, egg speckles
  for (const [x, y] of [[20, 26], [28, 22], [38, 25], [44, 29], [32, 30], [24, 32]]) {
    c.ellipse(x, y, 3, 3, [104, 186, 76], 1);
  }
  for (const [x, y] of [[25, 24], [35, 21], [41, 26], [29, 28], [38, 31]]) {
    c.ellipse(x, y, 2.8, 2.4, [242, 126, 44], 1);
  }
  for (const [x, y] of [[18, 29], [33, 25], [46, 27]]) {
    c.ellipse(x, y, 2.5, 2.5, [224, 128, 134], 1);
  }
  // Ornate dark-gold bowl
  c.poly([[8, 30], [56, 30], [48, 52], [16, 52]], [198, 152, 58], 1);
  c.poly([[12, 34], [52, 34], [45, 48], [19, 48]], [136, 94, 34], 1);
  c.rect(20, 52, 44, 57, [222, 178, 76], 1);
  c.save('sprites/olivier.png');
}

// 6. mayo_glob.png (64x64) - creamy mayonnaise blob
{
  const c = makeCanvas(64, 64);
  c.ellipse(32, 34, 22, 18, [238, 226, 176], 0.35, 8);
  c.ellipse(32, 35, 19, 17, [242, 234, 196], 1);
  c.ellipse(27, 30, 12, 10, [255, 252, 238], 1);
  c.ellipse(42, 42, 7, 6, [232, 222, 182], 1);
  c.ellipse(22, 26, 5, 4, [255, 255, 255], 0.9);
  c.save('sprites/mayo_glob.png');
}

// 7. fx/slash.png (128x128) - curved melee slash arc
{
  const c = makeCanvas(128, 128);
  const cx = 56, cy = 64;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      if (ang > -1.35 && ang < 1.35) {
        const arc = 1 - Math.abs(ang) / 1.35;
        const inner = 36 + (1 - arc) * 14;
        const outer = 58 + arc * 4;
        if (r >= inner && r <= outer) {
          const mid = (inner + outer) * 0.5;
          const t = 1 - Math.abs(r - mid) / ((outer - inner) * 0.5);
          const alpha = Math.pow(t, 0.7) * Math.pow(arc, 0.65);
          c.blend(x, y, 255, 236 - (1 - t) * 40, 178 - (1 - t) * 70, alpha);
        }
      }
    }
  }
  c.save('fx/slash.png');
}

// 8. fx/particle.png (32x32) - soft radial glow
{
  const c = makeCanvas(32, 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 15.5;
      if (d < 1) {
        const a = Math.pow(1 - d, 1.8);
        c.blend(x, y, 255, 255, 255, a);
      }
    }
  }
  c.save('fx/particle.png');
}

// 9. fx/mayo_puddle.png (128x128) - splattered mayo puddle decal
{
  const c = makeCanvas(128, 128);
  c.ellipse(64, 64, 48, 42, [238, 228, 186], 0.85, 8);
  c.ellipse(42, 46, 22, 18, [248, 240, 206], 0.85, 6);
  c.ellipse(88, 52, 20, 16, [244, 236, 198], 0.85, 6);
  c.ellipse(76, 86, 24, 18, [242, 232, 194], 0.85, 6);
  c.ellipse(38, 82, 16, 14, [246, 238, 204], 0.8, 5);
  c.ellipse(64, 62, 32, 26, [255, 250, 228], 0.75, 10);
  // Droplets
  for (const [x, y, r] of [[16, 64, 7], [110, 68, 6], [62, 14, 6], [96, 108, 5], [22, 100, 5]]) {
    c.ellipse(x, y, r, r * 0.85, [244, 236, 198], 0.8, 2);
  }
  c.save('fx/mayo_puddle.png');
}
