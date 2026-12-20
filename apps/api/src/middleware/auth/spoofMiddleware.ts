/**
 * @atlas
 * @kind middleware
 * @partOf feature:auth, superadmin
 * @uses none
 */
import { isSuperadmin as isSuperadminUser } from '@template/permissions';
import { normalizeEmail } from '@template/shared/utils';
import type { Context, Next } from 'hono';
import { actingUser } from '#/lib/context/actingUser';
import { fetchUserByEmail } from '#/lib/context/fetchUserByEmail';
import { fetchUserWithRelations } from '#/lib/context/fetchUserWithRelations';
import { isBatchSubRequest } from '#/lib/context/isBatchSubRequest';
import { isSuperadmin } from '#/lib/context/isSuperadmin';
import { setUserContext } from '#/lib/context/setUserContext';
import { makeError } from '#/lib/errors';
import { pendingTwoFactorAction } from '#/lib/twoFactor/pendingTwoFactorAction';
import type { AppEnv } from '#/types/appEnv';

export const spoofMiddleware = async (c: Context<AppEnv>, next: Next) => {
  // why: batch sub-requests inherit the parent batch's already-resolved identity and cannot re-spoof
  if (isBatchSubRequest(c)) return next();
  const spoofer = actingUser(c);
  if (!spoofer || !isSuperadmin(c)) return next();

  const rawEmail = c.req.header('x-spoof-user-email');
  if (!rawEmail) return next();

  if (pendingTwoFactorAction(c, spoofer)) {
    throw makeError({
      status: 403,
      message: 'Two-factor verification is required before spoofing another user',
    });
  }

  const spoofEmail = normalizeEmail(rawEmail);

  const spoofedBasic = await fetchUserByEmail(spoofEmail);
  if (!spoofedBasic) return next();
  if (isSuperadminUser(spoofedBasic))
    throw makeError({ status: 403, message: 'A superadmin cannot be spoofed' });

  const spoofedUser = await fetchUserWithRelations(spoofedBasic.id);
  if (!spoofedUser) return next();

  c.set('spoofedBy', spoofer);
  c.set('token', null);
  await setUserContext(c, spoofedUser);
  c.header('x-spoofing-user-email', spoofer.email);
  c.header('x-spoofed-user-email', spoofEmail);

  await next();
};
