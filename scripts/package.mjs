// Builds the file that is uploaded to the Microsoft Edge Add-ons store:
//   release/gw-tab-manager-<version>.zip
// containing everything in dist/ with manifest.json at the top level.
//
// Run through `npm run package`, which builds first. The zip is written by
// hand (no dependency) with fixed timestamps, so the same dist/ always
// produces byte-identical output.
//
// CI sets BUILD_NUMBER. It becomes a fourth version part, 0.1.0 -> 0.1.0.37,
// in the zip's name and in the manifest.json inside the zip, so every build
// released from main has its own, higher version. dist/ itself is not
// changed. Under GitHub Actions the version is also written as a step output.
import { crc32, deflateRawSync } from 'node:zlib';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const OUT_DIR = join(ROOT, 'release');

function fail(message) {
  console.error(`package: ${message}`);
  process.exit(1);
}

function listFiles(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
  );
}

// --- Checks ----------------------------------------------------------------
let manifestText;
let manifest;
try {
  manifestText = readFileSync(join(DIST, 'manifest.json'), 'utf8');
  manifest = JSON.parse(manifestText);
} catch {
  fail('dist/manifest.json not found - run `npm run build` first');
}
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  fail(`version mismatch: package.json is ${pkg.version}, public/manifest.json is ${manifest.version}`);
}
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version)) fail(`"${manifest.version}" is not a valid extension version`);

const files = listFiles(DIST).sort((a, b) => (a === 'manifest.json' ? -1 : b === 'manifest.json' ? 1 : a.localeCompare(b)));
const referenced = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  manifest.options_ui?.page,
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  manifest.default_locale && `_locales/${manifest.default_locale}/messages.json`,
].filter(Boolean);
for (const path of referenced) if (!files.includes(path)) fail(`manifest refers to ${path}, which is not in dist/`);
const stray = files.filter((f) => f.endsWith('.map') || f.startsWith('.'));
if (stray.length > 0) fail(`unexpected files in dist/: ${stray.join(', ')}`);

// --- Build number ----------------------------------------------------------
// A version is up to four integers, each 0-65535, with no leading zeros.
const build = process.env.BUILD_NUMBER ?? '';
let version = manifest.version;
let stampedManifest = null;
if (build !== '') {
  if (!/^\d+$/.test(build) || Number(build) > 65535) fail(`BUILD_NUMBER "${build}" is not an integer from 0 to 65535`);
  if (manifest.version.split('.').length > 3) {
    fail(`version ${manifest.version} already has four parts, so there is no room for a build number`);
  }
  version = `${manifest.version}.${Number(build)}`;
  // Replace the text rather than re-serialising, so the file keeps its formatting.
  const versionField = /("version"\s*:\s*")[^"]*(")/g;
  if ((manifestText.match(versionField) ?? []).length !== 1) fail('expected exactly one "version" field in dist/manifest.json');
  const stamped = manifestText.replace(versionField, `$1${version}$2`);
  if (JSON.parse(stamped).version !== version) fail('could not write the build number into manifest.json');
  stampedManifest = Buffer.from(stamped, 'utf8');
}

// --- Zip -------------------------------------------------------------------
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
const UTF8_NAMES = 0x0800;

const local = [];
const central = [];
let offset = 0;
for (const name of files) {
  const data = name === 'manifest.json' && stampedManifest ? stampedManifest : readFileSync(join(DIST, name));
  const deflated = deflateRawSync(data, { level: 9 });
  const stored = deflated.length >= data.length;
  const body = stored ? data : deflated;
  const nameBytes = Buffer.from(name, 'utf8');
  const crc = crc32(data) >>> 0;

  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4); // version needed
  header.writeUInt16LE(UTF8_NAMES, 6);
  header.writeUInt16LE(stored ? 0 : 8, 8);
  header.writeUInt16LE(DOS_TIME, 10);
  header.writeUInt16LE(DOS_DATE, 12);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(body.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(nameBytes.length, 26);
  local.push(header, nameBytes, body);

  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4); // version made by
  entry.writeUInt16LE(20, 6); // version needed
  entry.writeUInt16LE(UTF8_NAMES, 8);
  entry.writeUInt16LE(stored ? 0 : 8, 10);
  entry.writeUInt16LE(DOS_TIME, 12);
  entry.writeUInt16LE(DOS_DATE, 14);
  entry.writeUInt32LE(crc, 16);
  entry.writeUInt32LE(body.length, 20);
  entry.writeUInt32LE(data.length, 24);
  entry.writeUInt16LE(nameBytes.length, 28);
  entry.writeUInt32LE(offset, 42);
  central.push(entry, nameBytes);

  offset += header.length + nameBytes.length + body.length;
}

const centralBytes = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralBytes.length, 12);
end.writeUInt32LE(offset, 16);

mkdirSync(OUT_DIR, { recursive: true });
const outFile = join(OUT_DIR, `${pkg.name}-${version}.zip`);
const zip = Buffer.concat([...local, centralBytes, end]);
writeFileSync(outFile, zip);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);

console.log(`${files.length} files, ${(zip.length / 1024).toFixed(1)} KB`);
for (const f of files) console.log(`  ${f}`);
console.log(`\nwrote release/${pkg.name}-${version}.zip`);
