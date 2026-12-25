import { describe, expect, it } from 'bun:test';
import {
  contentDispositionForDownload,
  contentTypeSchema,
  fileStorageKey,
  fileStorageKeyNamespace,
  isSafeInlineContentType,
  sha256Schema,
} from '@template/shared/artifact';

describe('fileConstants', () => {
  it('builds namespaced storage keys from the registry', () => {
    expect(fileStorageKey(fileStorageKeyNamespace.upload, 'abc')).toBe('uploads/abc');
    expect(fileStorageKey(fileStorageKeyNamespace.object, 'abc')).toBe('objects/abc');
  });

  it('allows safe inline MIME types and rejects active scriptable types', () => {
    expect(isSafeInlineContentType('image/png')).toBe(true);
    expect(isSafeInlineContentType('text/plain; charset=utf-8')).toBe(true);
    expect(isSafeInlineContentType('application/pdf')).toBe(true);
    expect(isSafeInlineContentType('text/html')).toBe(false);
    expect(isSafeInlineContentType('text/html; charset=utf-8')).toBe(false);
    expect(isSafeInlineContentType('image/svg+xml')).toBe(false);
    expect(isSafeInlineContentType('application/javascript')).toBe(false);
  });

  it('forces attachment for unsafe inline content types and encodes RFC 5987 filenames safely', () => {
    expect(contentDispositionForDownload('evil.svg', 'image/svg+xml', 'inline')).toBe(
      `attachment; filename="evil.svg"; filename*=UTF-8''evil.svg`,
    );
    expect(contentDispositionForDownload('photo.png', 'image/png', 'inline')).toBe(
      `inline; filename="photo.png"; filename*=UTF-8''photo.png`,
    );
    expect(contentDispositionForDownload('résumé (2026)!.pdf', 'application/pdf', 'inline')).toBe(
      `inline; filename="r_sum_ (2026)!.pdf"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%282026%29%21.pdf`,
    );
    expect(contentDispositionForDownload('../bad\r\n"name.txt', 'text/plain', 'attachment')).toBe(
      `attachment; filename=".. bad _name.txt"; filename*=UTF-8''..%20bad%20%22name.txt`,
    );
    expect(contentDispositionForDownload('safe\u202Egpj.exe', 'application/octet-stream')).toBe(
      `attachment; filename="safe gpj.exe"; filename*=UTF-8''safe%20gpj.exe`,
    );
  });

  it('validates lowercase 64-char hex sha256 and safe MIME content types', () => {
    expect(sha256Schema.safeParse('a'.repeat(64)).success).toBe(true);
    expect(sha256Schema.safeParse('A'.repeat(64)).success).toBe(false);
    expect(sha256Schema.safeParse('short').success).toBe(false);

    expect(contentTypeSchema.safeParse('image/png').success).toBe(true);
    expect(contentTypeSchema.safeParse('text/plain; charset=utf-8').success).toBe(true);
    expect(contentTypeSchema.safeParse('text/plain\r\nX-Injected: 1').success).toBe(false);
    expect(contentTypeSchema.safeParse('text/plain\r\n; a="X-Injected: 1"').success).toBe(false);
    expect(contentTypeSchema.safeParse('text/plain\n;\nx=y').success).toBe(false);
  });
});
