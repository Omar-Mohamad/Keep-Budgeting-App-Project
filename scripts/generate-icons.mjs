import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function roundedBoxSdf(px, py, cx, cy, halfW, halfH, r) {
  const qx = Math.abs(px - cx) - (halfW - r);
  const qy = Math.abs(py - cy) - (halfH - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function blend(dst, src, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(src[0] * a + dst[0] * (1 - a)),
    Math.round(src[1] * a + dst[1] * (1 - a)),
    Math.round(src[2] * a + dst[2] * (1 - a)),
    Math.round(255 * Math.max(a, dst[3] / 255)),
  ];
}

function renderKeepIcon(size, maskable = false) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const bg = [0x20, 0x21, 0x24];
  const white = [0xff, 0xff, 0xff];
  const green = [0x43, 0xa0, 0x47];

  const pad = maskable ? 0 : size * 0.06;
  const half = size / 2 - pad;
  const cornerR = maskable ? 0 : size * 0.22;

  const scale = maskable ? 0.68 : 0.82;
  const mapCoord = (v) => size / 2 + ((v - 12) / 24) * size * scale;
  const strokeHalf = (2.4 / 24) * size * scale * 0.55;

  const dotX = mapCoord(19.5);
  const dotY = mapCoord(4.5);
  const dotR = size * scale * 0.105;

  for (let y = 0; y < size; y++) {
    const rowOffset = y * (1 + size * 4);
    raw[rowOffset] = 0;
    for (let x = 0; x < size; x++) {
      let px = [0, 0, 0, 0];
      const boxDist = roundedBoxSdf(x + 0.5, y + 0.5, size / 2, size / 2, half, half, cornerR);
      if (boxDist < 0.75) {
        px = blend(px, bg, 0.75 - boxDist);

        const d1 = distToSegment(x + 0.5, y + 0.5, mapCoord(7), mapCoord(4.5), mapCoord(7), mapCoord(19.5));
        const d2 = distToSegment(x + 0.5, y + 0.5, mapCoord(7), mapCoord(12), mapCoord(16), mapCoord(4.5));
        const d3 = distToSegment(x + 0.5, y + 0.5, mapCoord(10.5), mapCoord(10), mapCoord(17), mapCoord(19.5));
        const kDist = Math.min(d1, d2, d3) - strokeHalf;
        if (kDist < 0.75) {
          px = blend(px, white, 0.75 - kDist);
        }

        const dotDist = Math.hypot(x + 0.5 - dotX, y + 0.5 - dotY) - dotR;
        if (dotDist < 0.75) {
          px = blend(px, green, 0.75 - dotDist);
        }
      }

      const off = rowOffset + 1 + x * 4;
      raw[off] = px[0];
      raw[off + 1] = px[1];
      raw[off + 2] = px[2];
      raw[off + 3] = px[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderKeepIcon(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderKeepIcon(512, false));
fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), renderKeepIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderKeepIcon(180, true));
console.log('Generated PWA icons in public/icons/');