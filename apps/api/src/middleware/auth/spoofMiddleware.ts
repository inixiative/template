/**
 * @atlas
 * @kind middleware
 * @partOf feature:auth, superadmin
 * @uses none
 */
import { isSuperadmin as isSuperadminUser } from '@template/permissions';
import type { Context, Next } from 'hono';
import { actingUser } from '#/lib/context/actingUser';
import { isBatchSubRequest } from '#/lib/context/isBatchSubRequest';
import { isSuperadmin } from '#/lib/context/isSuperadmin';
import { setUserContext } from '#/lib/context/setUserContext';
import { makeError } from '#/lib/errors';
import { pendingTwoFactorAction } from '#/lib/twoFactor/pendingTwoFactorAction';
import { findUserByEmail, findUserWithRelations } from '#/modules/user/services/find';
import { normalizeEmail } from '#/modules/user/utils/normalizeEmail';
import type { AppEnv } from '#/types/appEnv';

export const SPOOF_USER_EMAIL_HEADER = 'x-spoof-user-email';
export const SPOOFING_USER_EMAIL_HEADER = 'x-spoofing-user-email';
export const SPOOFED_USER_EMAIL_HEADER = 'x-spoofed-user-email';
export const SPOOFED_USER_ID_HEADER = 'x-spoofed-user-id';

export const spoofMiddleware = async (c: Context<AppEnv>, next: Next) => {
  // why: batch sub-requests inherit the parent batch's already-resolved identity and cannot re-spoof
  if (isBatchSubRequest(c)) return next();
  const spoofer = actingUser(c);
  if (!spoofer || !isSuperadmin(c)) return next();

  const rawEmail = c.req.header(SPOOF_USER_EMAIL_HEADER);
  if (!rawEmail) return next();

  if (pendingTwoFactorAction(c, spoofer)) {
    throw makeError({
      status: 403,
      message: 'Two-factor verification is required before spoofing another user',
    });
  }

  const spoofEmail = normalizeEmail(rawEmail);

  const spoofedBasic = await findUserByEmail(spoofEmail);
  if (!spoofedBasic) return next();
  if (isSuperadminUser(spoofedBasic))
    throw makeError({ status: 403, message: 'A superadmin cannot be spoofed' });

  const spoofedUser = await findUserWithRelations(spoofedBasic.id);
  if (!spoofedUser) return next();

  c.set('spoofedBy', spoofer);
  c.set('token', null);
  await setUserContext(c, spoofedUser);
  c.header(SPOOFING_USER_EMAIL_HEADER, spoofer.email);
  c.header(SPOOFED_USER_EMAIL_HEADER, spoofEmail);
  c.header(SPOOFED_USER_ID_HEADER, spoofedUser.id);

  await next();
};
