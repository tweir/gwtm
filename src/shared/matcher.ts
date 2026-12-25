import type { Category } from './types';

export type CompileResult = { ok: true; regex: RegExp } | { ok: false; error: string };

const cache = new Map<string, CompileResult>();

/**
 * Compiles a pattern the way the extension matches it: a JavaScript regex,
 * case-insensitive, unanchored. Empty patterns are rejected because they would
 * match every tab.
 */
export function compilePattern(source: string): CompileResult {
  const hit = cache.get(source);
  if (hit) return hit;
  let result: CompileResult;
  if (source.trim() === '') {
    result = { ok: false, error: 'Pattern is empty' };
  } else {
    try {
      result = { ok: true, regex: new RegExp(source, 'i') };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // V8 prefixes with "Invalid regular expression: /src/i: " - keep the reason only.
      result = { ok: false, error: message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /s, '') };
    }
  }
  if (cache.size > 2000) cache.clear();
  cache.set(source, result);
  return result;
}

export function patternMatches(source: string, url: string): boolean {
  const c = compilePattern(source);
  return c.ok && c.regex.test(url);
}

export function categoryMatches(category: Category, url: string): boolean {
  return category.patterns.some((p) => patternMatches(p, url));
}

/** Ids of every category with at least one pattern matching `url`, in config order. */
export function categoriesFor(categories: readonly Category[], url: string): string[] {
  const ids: string[] = [];
  for (const c of categories) {
    if (categoryMatches(c, url)) ids.push(c.id);
  }
  return ids;
}
