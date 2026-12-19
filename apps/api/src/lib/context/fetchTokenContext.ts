/**
 * @atlas
 * @kind service
 * @partOf primitive:authz, primitive:requestContext
 * @uses infrastructure:prisma, infrastructure:redis, feature:users
 */

import {
  cacheKey,
  db,
  fetchThroughCache,
  hydrate,
  includeTargetEntitlements,
  toAccessor,
  type UserWithRelations,
  type WithTargetEntitlements,
} from '@template/db';
import type { Token, TokenOwnerModel } from '@template/db/generated/client/client';
import type { TokenWithRelations } from '#/lib/context/types';
import { findUserWithRelations } from '#/modules/user/services/find';

export type TokenContext = { token: TokenWithRelations; user: UserWithRelations | null };
export type TokenSignIn = { context: TokenContext; fetched: boolean };

const TOKEN_CACHE_TTL = 60 * 10;

const memberParts: Partial<Record<TokenOwnerModel, readonly string[]>> = {
  OrganizationUser: ['organization', 'user'],
  SpaceUser: ['organization', 'organizationUser', 'space', 'user'],
};

export const isTokenOwnerPresent = (
  token: Pick<Token, 'ownerModel'> & Record<string, unknown>,
): boolean => {
  const owner = token[toAccessor(token.ownerModel)] as Record<string, unknown> | undefined;
  return Boolean(owner) && (memberParts[token.ownerModel] ?? []).every((part) => owner?.[part]);
};

export const fetchTokenContext = async (keyHash: string): Promise<TokenSignIn | null> => {
  let fetched = false;
  const row = await fetchThroughCache<WithTargetEntitlements<Token> | null>(
    cacheKey('Token', { keyHash }),
    () => {
      fetched = true;
      return db.token.findUnique({
        where: { keyHash },
        include: includeTargetEntitlements('Token'),
      });
    },
    TOKEN_CACHE_TTL,
  );

  if (!row?.isActive) return null;
  if (row.expiresAt && row.expiresAt <= new Date()) return null;

  const token = await hydrate('token', row);
  if (!isTokenOwnerPresent(token)) return null;

  const user =
    token.ownerModel === 'User' && token.userId ? await findUserWithRelations(token.userId) : null;
  return { context: { token: token as unknown as TokenWithRelations, user }, fetched };
};
