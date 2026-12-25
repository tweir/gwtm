// Generates the extension icons (public/icons/{16,32,48,128}.png).
// Run with `npm run icons`. The drawing itself is in lib/icon.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { encodePng, renderIcon } from './lib/icon.mjs';

const OUT = fileURLToPath(new URL('../public/icons/', import.meta.url));

mkdirSync(OUT, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(`${OUT}${size}.png`, encodePng(size, renderIcon(size)));
  console.log(`wrote icons/${size}.png`);
}
