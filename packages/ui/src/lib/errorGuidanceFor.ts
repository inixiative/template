/**
 * @atlas
 * @kind utils, error
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import type { ApiErrorBody } from '@template/shared/errors';
import { isTwoFactorReverifyError } from '@template/ui/lib/auth/twoFactor';
import { navigateToLogin, navigateToTwoFactorReverify } from '@template/ui/lib/routeRedirect';
import { useAppStore } from '@template/ui/store';

export type ErrorGuidance = {
  advice: string;
  action?: { label: string; onClick: () => void };
};

export const errorGuidanceFor = (error: unknown): ErrorGuidance | undefined => {
  if (isTwoFactorReverifyError(error))
    return {
      advice: 'Two-factor verification required.',
      action: {
        label: 'Verify 2FA',
        onClick: () => navigateToTwoFactorReverify(useAppStore.getState),
      },
    };

  const guidance = (error as Partial<ApiErrorBody> | null | undefined)?.guidance;
  if (guidance === 'reauthenticate')
    return {
      advice: 'Your sign-in has ended. Please log in again.',
      action: { label: 'Login', onClick: () => navigateToLogin(useAppStore.getState) },
    };
  if (guidance === 'requestPermission')
    return { advice: 'Contact an administrator to request access.' };
  return undefined;
};
