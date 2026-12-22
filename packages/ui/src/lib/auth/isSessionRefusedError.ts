/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses none
 */
import { type ApiErrorBody, HTTP_ERROR_MAP } from '@template/shared/errors';

export const isSessionRefusedError = (error: unknown): boolean =>
  (error as Partial<ApiErrorBody> | null)?.error === HTTP_ERROR_MAP[401].label;
