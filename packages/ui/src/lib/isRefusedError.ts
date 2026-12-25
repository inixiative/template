/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { ApiErrorBody } from '@template/shared/errors';

export const isRefusedError = (error: unknown): boolean => {
  const label = (error as Partial<ApiErrorBody> | null)?.error;
  return label === 'PERMISSION_DENIED' || label === 'RESOURCE_NOT_FOUND';
};
