/**
 * @atlas
 * @kind service
 * @partOf feature:auth
 * @uses none
 */
import { AUTH_PATHS } from '@template/shared/auth/authPaths';
import { appUrls } from '@template/shared/utils/appUrls';
import { auth } from '#/lib/auth';

export const sendPasswordResetLink = async (email: string): Promise<void> => {
  await auth.api.requestPasswordReset({
    body: { email, redirectTo: appUrls.primaryFrontend(AUTH_PATHS.resetPassword) },
  });
};
