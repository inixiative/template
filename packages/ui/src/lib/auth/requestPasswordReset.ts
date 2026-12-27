/**
 * @atlas
 * @kind service
 * @partOf primitive:ui
 * @uses none
 */

import { AUTH_PATHS } from '@template/shared/auth/authPaths';
import { throwBetterAuthError } from '@template/ui/lib/auth/throwBetterAuthError';
import type { BetterAuthClient } from '@template/ui/store/types/auth';

export const requestPasswordReset = async (
  client: BetterAuthClient,
  email: string,
): Promise<void> => {
  const { error } = await client.requestPasswordReset({
    email,
    redirectTo: `${window.location.origin}${AUTH_PATHS.resetPassword}`,
  });
  if (error) throwBetterAuthError(error);
};
