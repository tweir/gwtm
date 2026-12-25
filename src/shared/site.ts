/** Key used when a tab has no parseable URL. */
export const NO_URL_KEY = '(no address)';

/**
 * The Site-level grouping key for a tab URL.
 *
 * - Web pages group by full host (`mail.google.com`, `localhost:3000`), with a
 *   leading `www.` dropped so `www.github.com` and `github.com` are one site.
 * - Everything else groups by scheme: `edge://`, `file://`, `chrome-extension://`,
 *   `about:`.
 */
export function siteKey(url: string): string {
  if (!url) return NO_URL_KEY;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return NO_URL_KEY;
  }
  if (u.protocol === 'http:' || u.protocol === 'https:') {
    return u.host.replace(/^www\./i, '').toLowerCase() || NO_URL_KEY;
  }
  // "about:blank", "data:..." have no authority part; "edge://x", "file:///x" do.
  return url.slice(u.protocol.length).startsWith('//') ? `${u.protocol}//` : u.protocol;
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A regex source matching every tab that {@link siteKey} would group under
 * `key`, or null when the key cannot be expressed as a pattern.
 */
export function patternForSite(key: string): string | null {
  if (!key || key === NO_URL_KEY) return null;
  if (key.endsWith(':') || key.endsWith('://')) return `^${escapeRegex(key)}`;
  // Host with an explicit port must match that port; a bare host matches any.
  const tail = /:\d+$/.test(key) ? '(/|$)' : '(/|:|$)';
  return `^https?://(www\\.)?${escapeRegex(key)}${tail}`;
}
