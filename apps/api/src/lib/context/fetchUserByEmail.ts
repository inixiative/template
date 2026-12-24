/**
 * @atlas
 * @kind service
 * @partOf primitive:authz, primitive:requestContext
 * @uses infrastructure:prisma, primitive:caching
 */
import { fetchCachedRecordWithTargetEntitlements } from '@template/db';
import type { User } from '@template/db/generated/client/client';

const USER_BY_EMAIL_CACHE_TTL = 60 * 10 + 6;

export const fetchUserByEmail = (email: string): Promise<User | null> =>
  fetchCachedRecordWithTargetEntitlements<User>('user', { email }, USER_BY_EMAIL_CACHE_TTL);
