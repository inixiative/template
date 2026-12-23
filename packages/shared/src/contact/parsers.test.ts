import { describe, expect, it } from 'bun:test';
import {
  canonicalUrl,
  parseBlueskyUrl,
  parseFacebookUrl,
  parseGithubUrl,
  parseInstagramUrl,
  parseLinkedinUrl,
  parseMastodonUrl,
  parseRedditUrl,
  parseSimpleHandleUrl,
  parseTelegramUrl,
  parseThreadsUrl,
  parseTiktokUrl,
  parseTwitterUrl,
  parseYoutubeUrl,
} from '@template/shared/contact/parsers';

describe('parseSimpleHandleUrl', () => {
  it('lowercases handle by default', () => {
    expect(parseSimpleHandleUrl('example.com', 'https://example.com/JohnDoe')).toBe('johndoe');
  });

  it('preserves case when caseInsensitive=false', () => {
    expect(
      parseSimpleHandleUrl('example.com', 'https://example.com/JohnDoe', {
        caseInsensitive: false,
      }),
    ).toBe('JohnDoe');
  });

  it('strips leading @', () => {
    expect(parseSimpleHandleUrl('example.com', 'https://example.com/@JohnDoe')).toBe('johndoe');
  });

  it('rejects mismatched host', () => {
    expect(() => parseSimpleHandleUrl('example.com', 'https://other.com/johndoe')).toThrow();
  });

  it('rejects unknown prefix when prefix supplied', () => {
    expect(() =>
      parseSimpleHandleUrl('example.com', 'https://example.com/wrong/x', { prefix: 'profile' }),
    ).toThrow();
  });
});

describe('parseLinkedinUrl', () => {
  it.each([
    ['/in/ as personal', 'https://linkedin.com/in/aron', 'personal', 'aron'],
    ['/company/ as company', 'https://www.linkedin.com/company/anthropic', 'company', 'anthropic'],
    ['/school/ as school', 'https://linkedin.com/school/mit/', 'school', 'mit'],
    [
      'without its query and fragment',
      'https://linkedin.com/in/aron?trk=ref#about',
      'personal',
      'aron',
    ],
  ] as const)('parses %s', (_case, url, classifier, handle) => {
    expect(parseLinkedinUrl(url)).toEqual({ classifier, handle });
  });

  it.each([
    ['an unknown prefix', 'https://linkedin.com/learning/x'],
    ['another host', 'https://facebook.com/in/aron'],
  ])('rejects %s', (_case, url) => {
    expect(() => parseLinkedinUrl(url)).toThrow();
  });
});

describe('parseGithubUrl', () => {
  it.each([
    ['a user by default', 'https://github.com/sindresorhus', undefined, 'user', 'sindresorhus'],
    ['the hinted classifier', 'https://github.com/anthropics', 'org', 'org', 'anthropics'],
    [
      'the owner of a repository URL',
      'https://github.com/anthropics/claude-code',
      undefined,
      'user',
      'anthropics',
    ],
  ] as const)('parses %s', (_case, url, hint, classifier, handle) => {
    expect(parseGithubUrl(url, hint)).toEqual({ classifier, handle });
  });
});

describe('handle-only URLs', () => {
  it.each([
    ['twitter x.com', parseTwitterUrl, 'https://x.com/elonmusk', 'elonmusk'],
    ['twitter twitter.com', parseTwitterUrl, 'https://twitter.com/jack', 'jack'],
    ['twitter @ and case', parseTwitterUrl, 'https://x.com/@Dril', 'dril'],
    ['telegram', parseTelegramUrl, 'https://t.me/durov', 'durov'],
    [
      'bluesky /profile/',
      parseBlueskyUrl,
      'https://bsky.app/profile/aron.bsky.social',
      'aron.bsky.social',
    ],
    ['facebook', parseFacebookUrl, 'https://facebook.com/zuck', 'zuck'],
    ['instagram', parseInstagramUrl, 'https://instagram.com/cristiano', 'cristiano'],
    ['threads @', parseThreadsUrl, 'https://threads.net/@zuck', 'zuck'],
    ['tiktok @', parseTiktokUrl, 'https://tiktok.com/@charlidamelio', 'charlidamelio'],
    ['reddit /u/', parseRedditUrl, 'https://reddit.com/u/spez', 'spez'],
    ['reddit /user/', parseRedditUrl, 'https://reddit.com/user/spez', 'spez'],
    ['youtube @', parseYoutubeUrl, 'https://youtube.com/@MrBeast', 'mrbeast'],
    ['youtube /c/', parseYoutubeUrl, 'https://youtube.com/c/MrBeast', 'mrbeast'],
    ['youtube /user/', parseYoutubeUrl, 'https://youtube.com/user/MrBeast', 'mrbeast'],
    ['youtube bare handle', parseYoutubeUrl, 'https://youtube.com/MrBeast', 'mrbeast'],
  ] as const)('parses %s', (_case, parse, url, handle) => {
    expect(parse(url)).toEqual({ handle });
  });

  it.each([
    ['bluesky without /profile/', parseBlueskyUrl, 'https://bsky.app/aron.bsky.social'],
    ['reddit without a prefix', parseRedditUrl, 'https://reddit.com/spez'],
    [
      'a youtube channel id, which is not a handle',
      parseYoutubeUrl,
      'https://youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA',
    ],
    ['youtube on another host', parseYoutubeUrl, 'https://vimeo.com/@mrbeast'],
  ] as const)('rejects %s', (_case, parse, url) => {
    expect(() => parse(url)).toThrow();
  });
});

describe('parseMastodonUrl', () => {
  it.each([
    ['https://mastodon.social/@Gargron', 'mastodon.social', 'gargron'],
    ['https://hachyderm.io/@aron', 'hachyderm.io', 'aron'],
  ])('reads the instance and handle of %s', (url, instance, handle) => {
    expect(parseMastodonUrl(url)).toEqual({ instance, handle });
  });

  it('rejects when handle segment lacks @', () => {
    expect(() => parseMastodonUrl('https://mastodon.social/gargron')).toThrow();
  });
});

describe('canonicalUrl', () => {
  it('lowercases host, strips protocol, www, and trailing slash', () => {
    expect(canonicalUrl('https://www.Example.COM/Path/')).toBe('example.com/Path');
  });

  it('drops fragment, keeps query', () => {
    expect(canonicalUrl('https://example.com/p#section')).toBe('example.com/p');
  });

  it('handles bare hosts', () => {
    expect(canonicalUrl('https://example.com')).toBe('example.com');
  });
});
