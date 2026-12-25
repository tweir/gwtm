// Generates the extension icons (public/icons/{16,32,48,128}.png) with no
// dependencies: shapes are rasterised with 4x supersampling and written through
// a minimal PNG encoder. Run with `npm run icons`.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../public/icons/', import.meta.url));
const BG = [37, 99, 235]; // #2563eb
const FG = [255, 255, 255];

// Shapes in unit coordinates (0..1): a rounded tile and three "tree rows",
// the lower two indented to suggest hierarchy.
const TILE = { x: 0.03, y: 0.03, w: 0.94, h: 0.94, r: 0.22 };
const BARS = [
  { x: 0.2, y: 0.22, w: 0.6, h: 0.14, r: 0.07 },
  { x: 0.36, y: 0.43, w: 0.44, h: 0.14, r: 0.07 },
  { x: 0.36, y: 0.64, w: 0.44, h: 0.14, r: 0.07 },
];

function inRoundedRect(px, py, s) {
  const cx = Math.min(Math.max(px, s.x + s.r), s.x + s.w - s.r);
  const cy = Math.min(Math.max(py, s.y + s.r), s.y + s.h - s.r);
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= s.r * s.r;
}

function render(size) {
  const SS = 4;
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let tile = 0;
      let bar = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = (x + (sx + 0.5) / SS) / size;
          const py = (y + (sy + 0.5) / SS) / size;
          if (!inRoundedRect(px, py, TILE)) continue;
          tile++;
          if (BARS.some((b) => inRoundedRect(px, py, b))) bar++;
        }
      }
      const i = (y * size + x) * 4;
      if (tile === 0) continue;
      const t = bar / tile;
      rgba[i] = Math.round(BG[0] + (FG[0] - BG[0]) * t);
      rgba[i + 1] = Math.round(BG[1] + (FG[1] - BG[1]) * t);
      rgba[i + 2] = Math.round(BG[2] + (FG[2] - BG[2]) * t);
      rgba[i + 3] = Math.round((tile / (SS * SS)) * 255);
    }
  }
  return rgba;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
  return out;
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(`${OUT}${size}.png`, png(size, render(size)));
  console.log(`wrote icons/${size}.png`);
}
