/**
 * @atlas
 * @kind validator, middleware
 * @partOf feature:auth
 * @uses primitive:errors
 */
import crypto from 'node:crypto';
import type { Context, Next } from 'hono';
import { makeError } from '#/lib/errors';
import type { AppEnv } from '#/types/appEnv';

// why: HMAC both sides with a transient per-request key so timingSafeEqual always compares
// equal-length 32-byte digests instead of leaking the secret's byte length via a length pre-check.
const compareSecret = (provided: string, expected: string): boolean => {
  const key = crypto.randomBytes(32);
  const a = crypto.createHmac('sha256', key).update(provided).digest();
  const b = crypto.createHmac('sha256', key).update(expected).digest();
  return crypto.timingSafeEqual(a, b);
};

export const validateInternalSecret = async (c: Context<AppEnv>, next: Next) => {
  const provided = c.req.header('x-internal-secret');
  const expected = process.env.INTERNAL_SHARED_SECRET;
  if (!expected) throw makeError({ status: 500, message: 'INTERNAL_SHARED_SECRET not configured' });
  if (!provided || !compareSecret(provided, expected)) {
    throw makeError({ status: 401, message: 'Unauthorized' });
  }
  return next();
};
