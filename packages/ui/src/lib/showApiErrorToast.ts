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

export const showApiErrorToast = (error: unknown) => {
  const { advice, action } = errorGuidanceFor(error) ?? {};
  if (advice && action) {
    toast.error(advice, { action });
    return;
  }

  let message = 'An error occurred';
  let guidance: ApiErrorBody['guidance'] | undefined;

  if (error && typeof error === 'object') {
    if ('message' in error && typeof error.message === 'string') message = error.message;
    if ('guidance' in error && typeof error.guidance === 'string')
      guidance = error.guidance as ApiErrorBody['guidance'];
    if ('fieldErrors' in error && error.fieldErrors && typeof error.fieldErrors === 'object') {
      const details = formatFieldErrors(
        error.fieldErrors as NonNullable<ApiErrorBody['fieldErrors']>,
      );
      if (details) message = details;
    }
  }

  const handlers = {
    fixInput: () => toast.error(`${message}. Please double check your data.`),
    tryAgain: () => toast.error(`${message}. Please try again.`),
    requestPermission: () => toast.error(`${message}. ${advice}`),
    refreshAndRetry: () =>
      toast.error(message, {
        action: { label: 'Refresh', onClick: () => window.location.reload() },
      }),
  } satisfies Partial<Record<NonNullable<ApiErrorBody['guidance']>, () => void>>;

  const handler = guidance && handlers[guidance as keyof typeof handlers];
  if (handler) handler();
  else
    toast.error(message, {
      action: {
        label: 'Contact Support',
        onClick: () =>
          useAppStore.getState().navigation.navigateKeepingSearchParams('/support', 'context'),
      },
    });
};
