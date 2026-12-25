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

type ErrorAdvice = {
  advice?: string;
  action?: { label: string; onClick: () => void };
};

const twoFactorReverifyAdvice: ErrorAdvice = {
  advice: 'Two-factor verification required.',
  action: {
    label: 'Verify 2FA',
    onClick: () => navigateToTwoFactorReverify(useAppStore.getState),
  },
};

const adviceByGuidance: Partial<Record<Guidance, ErrorAdvice>> = {
  fixInput: { advice: 'Please check the details and try again.' },
  tryAgain: { advice: 'Please try again.' },
  reauthenticate: {
    advice: 'Your sign-in has ended. Please log in again.',
    action: { label: 'Login', onClick: () => navigateToLogin(useAppStore.getState) },
  },
  requestPermission: { advice: 'Contact an administrator to request access.' },
  refreshAndRetry: { action: { label: 'Refresh', onClick: () => window.location.reload() } },
};

export const errorAdviceFor = (error: unknown): ErrorAdvice | undefined => {
  if (isTwoFactorReverifyError(error)) return twoFactorReverifyAdvice;
  const guidance = (error as Partial<ApiErrorBody> | null | undefined)?.guidance;
  return guidance && adviceByGuidance[guidance];
};
