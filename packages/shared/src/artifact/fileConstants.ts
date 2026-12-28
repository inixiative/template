/**
 * @atlas
 * @kind registry
 * @partOf feature:files
 * @uses none
 */
import { z } from 'zod';

export const FILE_MAX_BYTES = 100 * 1024 * 1024;
export const FILE_MAX_PENDING_VERSIONS = 10;
export const FILE_PRESIGN_EXPIRES_SECONDS = 900;
export const FILE_PENDING_GRACE_SECONDS = 60;
export const FILE_PURGE_RETENTION_DAYS = 30;
export const FILE_SWEEP_BATCH_LIMIT = 200;

export const fileStorageKeyNamespace = {
  upload: 'uploads',
  object: 'objects',
} as const;

export type FileStorageKeyNamespace =
  (typeof fileStorageKeyNamespace)[keyof typeof fileStorageKeyNamespace];

export const fileStorageKey = (namespace: FileStorageKeyNamespace, id: string): string =>
  `${namespace}/${id}`;

export const sha256Schema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, 'Must be a lowercase 64-character hex SHA-256 digest');

export const contentTypeSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(
    /^[\w!#$&^.+~-]+\/[\w!#$&^.+~-]+(?:[ \t]*;[ \t]*[\w!#$&^.+~-]+=(?:[\w!#$&^.+~-]+|"[^"\r\n\\]*"))*$/,
    'Must be a valid MIME content type',
  );

const SAFE_INLINE_CONTENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'text/plain',
] as const;

const safeInlineContentTypeSet = new Set<string>(SAFE_INLINE_CONTENT_TYPES);

export const normalizedContentType = (contentType: string): string =>
  (contentType.split(';')[0] ?? '').trim().toLowerCase();

export const isSafeInlineContentType = (contentType: string): boolean =>
  safeInlineContentTypeSet.has(normalizedContentType(contentType));

const encodeRfc5987 = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

// biome-ignore lint/suspicious/noControlCharactersInRegex: strip ASCII control and bidi override characters from Content-Disposition filenames
const UNSAFE_FILENAME_CHARS = /[\u0000-\u001f\u007f/\\\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g;

const sanitizeDownloadName = (name: string): string => {
  const cleaned = name.replace(UNSAFE_FILENAME_CHARS, ' ').trim();
  return cleaned || 'download';
};

export const contentDispositionForDownload = (
  name: string,
  contentType: string,
  disposition: 'inline' | 'attachment' = 'attachment',
): string => {
  const effectiveDisposition =
    disposition === 'inline' && isSafeInlineContentType(contentType) ? 'inline' : 'attachment';
  const sanitized = sanitizeDownloadName(name);
  const asciiFallback = sanitized.replace(/["\\\u0080-\uffff]/g, '_');
  return `${effectiveDisposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodeRfc5987(sanitized)}`;
};
