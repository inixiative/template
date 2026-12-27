/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { ApiErrorBody, Guidance } from '@template/shared/errors';
import { isTwoFactorReverifyError } from '@template/ui/lib/auth/twoFactor';
import { navigateToLogin, navigateToTwoFactorReverify } from '@template/ui/lib/routeRedirect';
import { useAppStore } from '@template/ui/store';

type DescribedGuidance = {
  message?: string;
  action?: { label: string; onClick: () => void };
};

const twoFactorReverifyDescription: DescribedGuidance = {
  message: 'Two-factor verification required.',
  action: {
    label: 'Verify 2FA',
    onClick: () => navigateToTwoFactorReverify(useAppStore.getState),
  },
};

const descriptionByGuidance: Partial<Record<Guidance, DescribedGuidance>> = {
  fixInput: { message: 'Please check the details and try again.' },
  tryAgain: { message: 'Please try again.' },
  reauthenticate: {
    message: 'Your sign-in has ended. Please log in again.',
    action: { label: 'Login', onClick: () => navigateToLogin(useAppStore.getState) },
  },
  requestPermission: { message: 'Contact an administrator to request access.' },
  refreshAndRetry: { action: { label: 'Refresh', onClick: () => window.location.reload() } },
};

export const describeGuidance = (error: unknown): DescribedGuidance | undefined => {
  if (isTwoFactorReverifyError(error)) return twoFactorReverifyDescription;
  const guidance = (error as Partial<ApiErrorBody> | null | undefined)?.guidance;
  return guidance && descriptionByGuidance[guidance];
};
