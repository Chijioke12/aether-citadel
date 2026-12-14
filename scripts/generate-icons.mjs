import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - r;
}

function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;
  const c0 = Math.min(Math.max((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y), 0), 1);
  const c1 = Math.min(Math.max((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y), 0), 1);
  const c2 = Math.min(Math.max((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y), 0), 1);
  const pq0x = v0x - e0x * c0, pq0y = v0y - e0y * c0;
  const pq1x = v1x - e1x * c1, pq1y = v1y - e1y * c1;
  const pq2x = v2x - e2x * c2, pq2y = v2y - e2y * c2;
  const s = Math.sign(e0x * e2y - e0y * e2x);
  const d = Math.min(
    pq0x * pq0x + pq0y * pq0y,
    pq1x * pq1x + pq1y * pq1y,
    pq2x * pq2x + pq2y * pq2y,
  );
  const w = Math.min(
    s * (v0x * e0y - v0y * e0x),
    s * (v1x * e1y - v1y * e1x),
    s * (v2x * e2y - v2y * e2x),
  );
  return -Math.sqrt(d) * Math.sign(w);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function blendColor(dst, r, g, b, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  dst[0] = lerp(dst[0], r, a);
  dst[1] = lerp(dst[1], g, a);
  dst[2] = lerp(dst[2], b, a);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function renderSquareRoundedIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size * 0.5;
  const pad = size * 0.035;
  const boxHalf = half - pad;
  const cornerRadius = size * 0.22; // Square rounded corners shape
  const aa = 1.25;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5 - half;
      const py = y + 0.5 - half;

      // Normalized coordinates [-1, 1] inside rounded square
      const nx = px / boxHalf;
      const ny = py / boxHalf;

      const dBox = sdRoundedBox(px, py, boxHalf, boxHalf, cornerRadius);
      const maskAlpha = 1 - smoothstep(-aa, aa, dBox);
      if (maskAlpha <= 0) continue;

      // Stepped cel-shaded twilight sky background inside rounded square
      const skyT = Math.max(0, Math.min(1, (ny + 1) * 0.5));
      const steppedSky = Math.floor(skyT * 5) / 5;
      const rgb = [
        lerp(14, 30, steppedSky),
        lerp(77, 41, steppedSky),
        lerp(146, 95, steppedSky),
      ];

      // Sun disc in upper-right quadrant
      const dSun = Math.hypot(nx - 0.36, ny + 0.34) - 0.24;
      if (dSun < 0.06) {
        const sunFill = 1 - smoothstep(-0.02, 0.02, dSun);
        const halo = (1 - smoothstep(0, 0.06, dSun)) * 0.35;
        blendColor(rgb, 251, 191, 36, halo);
        blendColor(rgb, 254, 243, 199, sunFill);
      }

      // Lower citadel viaduct silhouette band
      if (ny > 0.42) {
        const band = ny > 0.62 ? [15, 23, 42] : [51, 65, 85];
        const a = smoothstep(0.4, 0.45, ny);
        blendColor(rgb, band[0], band[1], band[2], a);
      }

      // Golden cel-shaded Sparrow Wing delta craft silhouette + dark ink outline
      const dShipBody = sdTriangle(nx, ny, 0, -0.58, -0.58, 0.34, 0.58, 0.34);
      const dCutout = sdTriangle(nx, ny, 0, 0.06, -0.26, 0.38, 0.26, 0.38);
      const dShip = Math.max(dShipBody, -dCutout);

      const outlineW = 0.065;
      const shipOutlineA = 1 - smoothstep(outlineW - 0.025, outlineW + 0.025, dShip);
      const shipFillA = 1 - smoothstep(-0.025, 0.025, dShip);

      if (shipOutlineA > 0) {
        blendColor(rgb, 9, 13, 22, shipOutlineA);
      }
      if (shipFillA > 0) {
        const shade = nx < 0 ? [251, 191, 36] : [217, 119, 6]; // 2-tone cel lighting
        blendColor(rgb, shade[0], shade[1], shade[2], shipFillA);
      }

      // Cyan canopy / core crystal
      const dCore = sdTriangle(nx, ny, 0, -0.26, -0.13, 0.05, 0.13, 0.05);
      const coreA = 1 - smoothstep(-0.025, 0.025, dCore);
      if (coreA > 0) {
        blendColor(rgb, 56, 189, 248, coreA);
      }

      // Subtle inner rim highlight & crisp outer border on rounded square
      const borderBand = Math.abs(dBox + 1.1) - 1.0;
      const borderA = 1 - smoothstep(-0.6, 0.6, borderBand);
      blendColor(rgb, 248, 250, 252, borderA * 0.28);

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(rgb[0]);
      rgba[idx + 1] = Math.round(rgb[1]);
      rgba[idx + 2] = Math.round(rgb[2]);
      rgba[idx + 3] = Math.round(maskAlpha * 255);
    }
  }

  return encodePng(size, size, rgba);
}

export function generateAllIcons(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [56, 112]) {
    const png = renderSquareRoundedIcon(size);
    fs.writeFileSync(path.join(outDir, `icon-${size}.png`), png);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const iconsDir = path.resolve(process.cwd(), 'public/icons');
  generateAllIcons(iconsDir);
  console.log('Generated rounded-square icons in', iconsDir);
}
