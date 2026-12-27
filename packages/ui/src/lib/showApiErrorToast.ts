/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses none
 */
import { describeError } from '@template/ui/lib/describeError';
import { describeGuidance } from '@template/ui/lib/describeGuidance';
import { toast } from '@template/ui/lib/toast';
import { useAppStore } from '@template/ui/store';

export const doesQueryMetaSkipErrorToast = (meta: unknown) => {
  if (!meta || typeof meta !== 'object') return false;
  return 'skipErrorToast' in meta && meta.skipErrorToast === true;
};

export const hasInlineErrorCard = (meta: unknown) => {
  if (!meta || typeof meta !== 'object') return false;
  return 'hasInlineErrorCard' in meta && meta.hasInlineErrorCard === true;
};

const contactSupport = {
  label: 'Contact Support',
  onClick: () =>
    useAppStore.getState().navigation.navigateKeepingSearchParams('/support', 'context'),
};

export const showApiErrorToast = (error: unknown) => {
  const { message: guidanceMessage, action } = describeGuidance(error) ?? {
    action: contactSupport,
  };
  if (guidanceMessage && action) {
    toast.error(guidanceMessage, { action });
    return;
  }
  const { message } = describeError(error);
  toast.error(guidanceMessage ? `${message}. ${guidanceMessage}` : message, { action });
};
