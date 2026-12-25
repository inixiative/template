/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:storage
 * @uses none
 */
export const isStorageNotFoundError = (error: unknown): boolean =>
  error instanceof Error &&
  error.name !== 'NoSuchBucket' &&
  (error.name === 'NoSuchKey' ||
    error.name === 'NotFound' ||
    (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404);
