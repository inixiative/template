/**
 * @atlas
 * @kind service
 * @partOf feature:auth
 * @uses none
 */
import { auth } from '#/lib/auth';
import { webAppUrl } from '#/lib/webAppUrl';

export const sendAccountSetupLink = async (email: string): Promise<void> => {
  await auth.api.requestPasswordReset({
    body: { email, redirectTo: webAppUrl('/resetPassword') },
  });
};
