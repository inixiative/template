/**
 * @atlas
 * @kind handler
 * @partOf primitive:appEvents
 * @uses none
 */
import { makeAppEvent } from '#/appEvents/makeAppEvent';

export type UserPasswordResetRequestedPayload = {
  userId: string;
  emailVerified: boolean;
  passwordResetUrl: string;
};

export const userPasswordResetRequested = makeAppEvent<UserPasswordResetRequestedPayload>({
  email: (data) => [
    {
      template: data.emailVerified ? 'password-reset' : 'account-setup',
      data: { userId: data.userId, passwordResetUrl: data.passwordResetUrl },
    },
  ],
});
