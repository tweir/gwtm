import { describe, expect, it } from 'vitest';
import { NO_URL_KEY, patternForSite, siteKey } from '../src/shared/site';

describe('siteKey', () => {
  it('uses the full hostname, keeping subdomains apart', () => {
    expect(siteKey('https://mail.google.com/mail/u/0/')).toBe('mail.google.com');
    expect(siteKey('https://docs.google.com/document/d/1')).toBe('docs.google.com');
  });

  it('drops a leading www. and lower-cases', () => {
    expect(siteKey('https://www.GitHub.com/tweir')).toBe('github.com');
    expect(siteKey('http://github.com/')).toBe('github.com');
  });

  it('keeps non-default ports', () => {
    expect(siteKey('http://localhost:3000/app')).toBe('localhost:3000');
    expect(siteKey('https://example.com:443/')).toBe('example.com');
  });

  it('groups non-web tabs by scheme', () => {
    expect(siteKey('edge://settings/profiles')).toBe('edge://');
    expect(siteKey('file:///C:/notes/todo.txt')).toBe('file://');
    expect(siteKey('chrome-extension://abcdef/manager.html')).toBe('chrome-extension://');
    expect(siteKey('about:blank')).toBe('about:');
  });

  it('handles missing or unparseable URLs', () => {
    expect(siteKey('')).toBe(NO_URL_KEY);
    expect(siteKey('not a url')).toBe(NO_URL_KEY);
  });
});

describe('patternForSite', () => {
  const matches = (key: string, url: string) => new RegExp(patternForSite(key)!, 'i').test(url);

  it('matches the host with or without www, on any port', () => {
    expect(matches('github.com', 'https://github.com/tweir')).toBe(true);
    expect(matches('github.com', 'http://www.github.com/')).toBe(true);
    expect(matches('github.com', 'https://github.com:8443/x')).toBe(true);
  });

  it('does not match other hosts', () => {
    expect(matches('github.com', 'https://gist.github.com/')).toBe(false);
    expect(matches('github.com', 'https://github.community/')).toBe(false);
    expect(matches('github.com', 'https://githubxcom/')).toBe(false);
    expect(matches('github.com', 'https://example.com/?next=https://github.com/')).toBe(false);
  });

  it('pins an explicit port', () => {
    expect(matches('localhost:3000', 'http://localhost:3000/app')).toBe(true);
    expect(matches('localhost:3000', 'http://localhost:30001/app')).toBe(false);
    expect(matches('localhost:3000', 'http://localhost:5173/')).toBe(false);
  });

  it('agrees with siteKey for scheme groups', () => {
    expect(matches('edge://', 'edge://settings/')).toBe(true);
    expect(matches('about:', 'about:blank')).toBe(true);
    expect(matches('file://', 'https://example.com/file://')).toBe(false);
  });

  it('returns null when there is nothing to match', () => {
    expect(patternForSite(NO_URL_KEY)).toBeNull();
    expect(patternForSite('')).toBeNull();
  });
});
