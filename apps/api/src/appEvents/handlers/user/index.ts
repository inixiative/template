import { type UserCreatedPayload, userCreated } from '#/appEvents/handlers/user/userCreated';
import {
  type UserEmailVerifiedPayload,
  userEmailVerified,
} from '#/appEvents/handlers/user/userEmailVerified';
import {
  type UserPasswordResetRequestedPayload,
  userPasswordResetRequested,
} from '#/appEvents/handlers/user/userPasswordResetRequested';
import { type UserRedactedPayload, userRedacted } from '#/appEvents/handlers/user/userRedacted';
import { type UserUpdatedPayload, userUpdated } from '#/appEvents/handlers/user/userUpdated';
import {
  type UserVerificationRequestedPayload,
  userVerificationRequested,
} from '#/appEvents/handlers/user/userVerificationRequested';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type UserAppEventPayloads = {
  'user.created': UserCreatedPayload;
  'user.updated': UserUpdatedPayload;
  'user.redacted': UserRedactedPayload;
  'user.verificationRequested': UserVerificationRequestedPayload;
  'user.emailVerified': UserEmailVerifiedPayload;
  'user.passwordResetRequested': UserPasswordResetRequestedPayload;
};

export const userAppEventNames = {
  userCreated: 'user.created',
  userUpdated: 'user.updated',
  userRedacted: 'user.redacted',
  userVerificationRequested: 'user.verificationRequested',
  userEmailVerified: 'user.emailVerified',
  userPasswordResetRequested: 'user.passwordResetRequested',
} as const;

export const userAppEventHandlers: Record<keyof UserAppEventPayloads, AppEventHandlerFn> = {
  'user.created': userCreated,
  'user.updated': userUpdated,
  'user.redacted': userRedacted,
  'user.verificationRequested': userVerificationRequested,
  'user.emailVerified': userEmailVerified,
  'user.passwordResetRequested': userPasswordResetRequested,
};
