// Checks the store listing text against the Microsoft Edge Add-ons limits:
//   npm run check-listing
// It reads the marked blocks in docs/store-listing.md, the extension name and
// description in public/_locales/en/messages.json, and PRIVACY.md, and fails
// if a limit is exceeded or another browser is named (the store's policies do
// not allow a listing or its privacy policy to refer to other browsers).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
const listing = read('docs/store-listing.md');
const messages = JSON.parse(read('public/_locales/en/messages.json'));

function block(name) {
  const match = new RegExp(`<!-- listing:${name} -->\\r?\\n([\\s\\S]*?)\\r?\\n<!-- /listing -->`).exec(listing);
  if (!match) throw new Error(`docs/store-listing.md has no "${name}" block`);
  return match[1].replace(/\r\n/g, '\n');
}
/** A paragraph wrapped over several lines in the file is pasted as one line. */
const unwrap = (text) => text.replace(/\n(?!\n)/g, ' ').trim();

const results = [];
function check(label, ok, detail) {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}: ${detail}`);
}
function length(label, text, min, max) {
  check(label, text.length >= min && text.length <= max, `${text.length} characters (${min ? `${min} to ` : 'at most '}${max})`);
}

const description = block('description');
const terms = block('search-terms').split('\n').map((t) => t.trim()).filter(Boolean);
const words = terms.reduce((n, t) => n + t.split(/\s+/).length, 0);
const longest = terms.reduce((a, b) => (b.length > a.length ? b : a), '');

length('Extension name', messages.extName.message, 1, 45);
length('Short description', messages.extDescription.message, 1, 132);
length('Description', description, 250, 10_000);
check('Search terms', terms.length <= 7, `${terms.length} terms (at most 7)`);
check('Search terms', words <= 21, `${words} words in total (at most 21)`);
check('Search terms', longest.length <= 30, `longest is "${longest}", ${longest.length} characters (at most 30)`);
length('Single purpose', unwrap(block('single-purpose')), 1, 1000);
length('Justification for tabs', unwrap(block('justify-tabs')), 1, 1000);
length('Justification for storage', unwrap(block('justify-storage')), 1, 1000);
length('Notes for certification', block('certification-notes'), 1, 2000);

const OTHER_BROWSERS = /\b(chrome|chromium|firefox|safari|opera|brave|vivaldi)\b/i;
const publicText = {
  'Extension name and short description': `${messages.extName.message}\n${messages.extDescription.message}`,
  Description: description,
  'Search terms': terms.join('\n'),
  'Notes for certification': block('certification-notes'),
  'PRIVACY.md': read('PRIVACY.md'),
};
for (const [label, text] of Object.entries(publicText)) {
  const found = OTHER_BROWSERS.exec(text);
  check(label, !found, found ? `names another browser: "${found[0]}"` : 'names no other browser');
}

if (results.includes(false)) process.exit(1);
