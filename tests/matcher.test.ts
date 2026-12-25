import { describe, expect, it } from 'vitest';
import { categoriesFor, compilePattern, patternMatches } from '../src/shared/matcher';
import type { Category } from '../src/shared/types';

const cat = (id: string, ...patterns: string[]): Category => ({ id, name: id, color: '#000000', patterns });

describe('compilePattern', () => {
  it('compiles valid regexes case-insensitively', () => {
    const c = compilePattern('GitHub\\.com');
    expect(c.ok).toBe(true);
    expect(patternMatches('GitHub\\.com', 'https://github.com/')).toBe(true);
  });

  it('is unanchored unless the pattern anchors itself', () => {
    expect(patternMatches('issues', 'https://github.com/a/b/issues/3')).toBe(true);
    expect(patternMatches('^issues', 'https://github.com/a/b/issues/3')).toBe(false);
  });

  it('reports invalid regexes with a short reason', () => {
    const c = compilePattern('(unclosed');
    expect(c.ok).toBe(false);
    if (!c.ok) {
      expect(c.error).not.toMatch(/^Invalid regular expression/);
      expect(c.error.length).toBeGreaterThan(0);
    }
  });

  it('rejects empty patterns instead of matching everything', () => {
    expect(compilePattern('').ok).toBe(false);
    expect(compilePattern('   ').ok).toBe(false);
    expect(patternMatches('', 'https://example.com/')).toBe(false);
  });
});

describe('categoriesFor', () => {
  const categories = [cat('dev', 'github\\.com', 'localhost'), cat('work', 'github\\.com/contoso'), cat('broken', '(')];

  it('returns every matching category in config order', () => {
    expect(categoriesFor(categories, 'https://github.com/contoso/app')).toEqual(['dev', 'work']);
  });

  it('returns a single match', () => {
    expect(categoriesFor(categories, 'https://github.com/tweir')).toEqual(['dev']);
  });

  it('returns nothing for unmatched URLs and ignores invalid patterns', () => {
    expect(categoriesFor(categories, 'https://example.com/(')).toEqual([]);
  });
});
