/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { ApiErrorBody } from '@template/shared/errors';
import { describeGuidance } from '@template/ui/lib/describeGuidance';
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
  const { message: guidanceMessage, action } = describeGuidance(error) ?? {
    action: contactSupport,
  };
  if (guidanceMessage && action) {
    toast.error(guidanceMessage, { action });
    return;
  }
  const message = messageOf(error);
  toast.error(guidanceMessage ? `${message}. ${guidanceMessage}` : message, { action });
};
