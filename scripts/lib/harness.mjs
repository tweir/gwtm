// Shared by the scripts that drive the built extension in a real browser.
import { chromium } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The built extension; E2E_EXTENSION_DIR overrides it (e.g. the unzipped store package). */
export const DIST = process.env.E2E_EXTENSION_DIR ? resolve(process.env.E2E_EXTENSION_DIR) : fileURLToPath(new URL('../../dist', import.meta.url));

/**
 * Starts a browser with the extension loaded in a throwaway profile.
 * E2E_CHANNEL picks the browser: Playwright's Chromium (default) or `msedge`.
 */
export async function launchWithExtension({ extensionDir = DIST, args = [], ...contextOptions } = {}) {
  const profileDir = mkdtempSync(join(tmpdir(), 'gwtm-'));
  const context = await chromium.launchPersistentContext(profileDir, {
    channel: process.env.E2E_CHANNEL ?? 'chromium',
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`, ...args],
    ...contextOptions,
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const extensionId = new URL(worker.url()).host;
  return {
    context,
    worker,
    extensionId,
    url: (page) => `chrome-extension://${extensionId}/${page}`,
    async close() {
      await context.close();
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

/** Writes a whole configuration straight into the extension's storage. */
export function setConfig(worker, categories, settings = { protectPinned: true }) {
  return worker.evaluate(
    async ({ categories, settings }) => {
      await chrome.storage.sync.clear();
      const items = { meta: { version: 1, order: categories.map((c) => c.id), settings } };
      for (const c of categories) items[`cat:${c.id}`] = c;
      await chrome.storage.sync.set(items);
    },
    { categories, settings },
  );
}
