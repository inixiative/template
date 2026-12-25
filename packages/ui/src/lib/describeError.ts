/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { ApiErrorBody } from '@template/shared/errors';
import { formatFieldErrors } from '@template/ui/lib/formatFieldErrors';

export type DescribedError = { message: string; detail?: string };

const rawMessage = (error: unknown): string | undefined => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const { fieldErrors } = error as Partial<ApiErrorBody>;
    const fieldMessage = fieldErrors && formatFieldErrors(fieldErrors);
    if (fieldMessage) return fieldMessage;
    const obj = error as Record<string, unknown>;
    for (const key of ['message', 'error', 'code', 'statusText']) {
      if (typeof obj[key] === 'string' && obj[key]) return obj[key] as string;
    }
  }
  return undefined;
};

export const describeError = (error: unknown, friendly?: string): DescribedError => {
  const message = rawMessage(error);
  if (friendly) return { message: friendly, detail: message === friendly ? undefined : message };
  return {
    // why: an API error that is plain text is a proxy's error page, not words for a person
    message: (typeof error !== 'string' && message) || 'Request failed',
    detail: error instanceof Error ? error.stack : undefined,
  };
};
