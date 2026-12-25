/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { ApiErrorBody } from '@template/shared/errors';
import { errorGuidanceFor } from '@template/ui/lib/errorGuidanceFor';
import { formatFieldErrors } from '@template/ui/lib/formatFieldErrors';
import { toast } from '@template/ui/lib/toast';
import { useAppStore } from '@template/ui/store';

export const doesQueryMetaSkipErrorToast = (meta: unknown) => {
  if (!meta || typeof meta !== 'object') return false;
  return 'skipErrorToast' in meta && meta.skipErrorToast === true;
};

const contactSupport = {
  label: 'Contact Support',
  onClick: () =>
    useAppStore.getState().navigation.navigateKeepingSearchParams('/support', 'context'),
};

const messageOf = (error: unknown): string => {
  const { message, fieldErrors } = (error ?? {}) as Partial<ApiErrorBody>;
  return (
    (fieldErrors && formatFieldErrors(fieldErrors)) ||
    (typeof message === 'string' ? message : 'An error occurred')
  );
};

export const showApiErrorToast = (error: unknown) => {
  const { advice, action } = errorGuidanceFor(error) ?? { action: contactSupport };
  if (advice && action) {
    toast.error(advice, { action });
    return;
  }
  const message = messageOf(error);
  toast.error(advice ? `${message}. ${advice}` : message, { action });
};
