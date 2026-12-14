import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { generateAllIcons } from './generate-icons.mjs';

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

/**
 * Pure Node.js ZIP writer (Deflate + Store) compatible with WebIDE / KaiOS / OmniSD.
 * @param {Array<{name: string, data: Buffer, compress?: boolean}>} entries
 */
function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const raw = entry.data;
    const crc = crc32(raw);

    let method = 0;
    let payload = raw;
    if (entry.compress !== false && raw.length > 0) {
      const deflated = zlib.deflateRawSync(raw, { level: 9 });
      if (deflated.length < raw.length) {
        method = 8;
        payload = deflated;
      }
    }

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function collectDistFiles(dir, baseDir) {
  const results = [];
  const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');

    // Exclude AI Studio uploaded screenshot folder and hidden/junk files
    if (
      relPath === 'assets/aistudio' ||
      relPath.startsWith('assets/aistudio/') ||
      item.name === '.DS_Store'
    ) {
      continue;
    }

    if (item.isDirectory()) {
      results.push(...collectDistFiles(fullPath, baseDir));
    } else if (item.isFile()) {
      results.push({
        name: relPath,
        data: fs.readFileSync(fullPath),
      });
    }
  }
  return results;
}

export function packageOmniSd() {
  const rootDir = process.cwd();
  const distDir = path.join(rootDir, 'dist');
  const publicIconsDir = path.join(rootDir, 'public/icons');
  const distIconsDir = path.join(distDir, 'icons');
  const releaseDir = path.join(rootDir, 'release');

  if (!fs.existsSync(distDir)) {
    throw new Error('dist directory does not exist. Run vite build first.');
  }

  // Ensure programmatic rounded-square icons are freshly generated in both public and dist
  generateAllIcons(publicIconsDir);
  generateAllIcons(distIconsDir);

  const manifestPath = path.join(distDir, 'manifest.webapp');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('dist/manifest.webapp not found.');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const originHost = String(manifest.origin || 'app://aether-citadel.app')
    .replace(/^app:\/\//, '')
    .replace(/\/+$/, '');

  // 1. application.zip (WebIDE-compatible KaiOS/FFOS app, excluding assets/aistudio)
  const appEntries = collectDistFiles(distDir, distDir);
  const applicationZipBuf = buildZipBuffer(appEntries);

  // 2. update.webapp (empty file, required by OmniSD format)
  const updateWebappBuf = Buffer.alloc(0);

  // 3. metadata.json in OmniSD format
  const metadataBuf = Buffer.from(
    JSON.stringify({
      version: 1,
      manifestURL: `app://${originHost}/manifest.webapp`,
    }) + '\n',
    'utf8',
  );

  const finalZipBuf = buildZipBuffer([
    { name: 'application.zip', data: applicationZipBuf, compress: false },
    { name: 'update.webapp', data: updateWebappBuf, compress: false },
    { name: 'metadata.json', data: metadataBuf, compress: true },
  ]);

  fs.mkdirSync(releaseDir, { recursive: true });
  const outZipPath = path.join(releaseDir, 'aether-citadel-omnisd.zip');
  fs.writeFileSync(outZipPath, finalZipBuf);

  return {
    outZipPath,
    appFileCount: appEntries.length,
    bytes: finalZipBuf.length,
    manifestURL: `app://${originHost}/manifest.webapp`,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const info = packageOmniSd();
  console.log(
    `Packaged OmniSD release: ${info.outZipPath} (${info.bytes} bytes, ${info.appFileCount} app files, ${info.manifestURL})`,
  );
}
