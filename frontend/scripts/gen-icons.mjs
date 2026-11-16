// Gera os ícones PNG do SinceNow (anel de progresso + ponto sobre degradê índigo→violeta) sem dependências.
// Mesmo desenho de public/icon.svg. Saídas em public/: icon-192, icon-512 (cantos arredondados, "any"),
// icon-maskable-512 (sangria total, conteúdo na zona segura do Android) e apple-touch-icon (180, sangria total).
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const FROM = [0x4f, 0x46, 0xe5];
const TO = [0x8b, 0x5c, 0xf6];
const SS = 4; // supersampling por eixo (bordas suaves)

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Coordenadas em 0..512 (o mesmo viewBox do SVG). */
const R = 132, HALF = 23, CAP = [256, 124], END = [124, 256], DOT = 40;

function inLogo(x, y) {
  if (Math.hypot(x - 256, y - 256) <= DOT) return true;
  const dx = x - 256, dy = y - 256;
  const d = Math.hypot(dx, dy);
  // O arco vai do topo (-90°) até a esquerda (180°), no sentido horário: o quadrante superior esquerdo fica aberto.
  if (Math.abs(d - R) <= HALF && !(dx < 0 && dy < 0)) return true;
  // Pontas arredondadas
  return Math.hypot(x - CAP[0], y - CAP[1]) <= HALF || Math.hypot(x - END[0], y - END[1]) <= HALF;
}

function inRounded(x, y, radius) {
  const cx = Math.min(Math.max(x, radius), 512 - radius);
  const cy = Math.min(Math.max(y, radius), 512 - radius);
  return Math.hypot(x - cx, y - cy) <= radius;
}

function png(size, { rounded }) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const scale = 512 / size;
  for (let py = 0; py < size; py++) {
    raw[py * stride] = 0;
    for (let px = 0; px < size; px++) {
      let white = 0, inside = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) * scale;
          const y = (py + (sy + 0.5) / SS) * scale;
          if (rounded && !inRounded(x, y, 112)) continue;
          inside++;
          if (inLogo(x, y)) white++;
        }
      }
      const t = (px + py) / (2 * size);
      const o = py * stride + 1 + px * 4;
      const total = SS * SS;
      const w = inside ? white / inside : 0;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round((FROM[i] + (TO[i] - FROM[i]) * t) * (1 - w) + 255 * w);
      raw[o + 3] = Math.round((inside / total) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', png(192, { rounded: true }));
writeFileSync('public/icon-512.png', png(512, { rounded: true }));
writeFileSync('public/icon-maskable-512.png', png(512, { rounded: false }));
writeFileSync('public/apple-touch-icon.png', png(180, { rounded: false }));
console.log('ícones gerados em public/');
