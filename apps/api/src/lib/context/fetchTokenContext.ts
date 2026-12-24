/**
 * @atlas
 * @kind service
 * @partOf primitive:authz, primitive:requestContext
 * @uses infrastructure:prisma, infrastructure:redis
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
import { fetchRelationsOfUser } from '#/lib/context/fetchUserWithRelations';
import type { TokenWithRelations } from '#/lib/context/types';

export type TokenContext = { token: TokenWithRelations; user: UserWithRelations | null };
export type TokenSignIn = { context: TokenContext; fetched: boolean };

const TOKEN_CACHE_TTL = 60 * 10;

const memberParts: Partial<Record<TokenOwnerModel, readonly string[]>> = {
  OrganizationUser: ['organization', 'user'],
  SpaceUser: ['organization', 'organizationUser', 'space', 'user'],
};

type TokenOwnerFields = Pick<
  TokenWithRelations,
  | 'ownerModel'
  | 'user'
  | 'organization'
  | 'organizationUser'
  | 'space'
  | 'spaceUser'
  | 'integration'
>;

export const isTokenOwnerPresent = (token: TokenOwnerFields): boolean => {
  const owner = token[toAccessor(token.ownerModel) as keyof TokenOwnerFields] as
    | Record<string, unknown>
    | null
    | undefined;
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

  const token = (await hydrate('token', row)) as unknown as TokenWithRelations;
  if (!isTokenOwnerPresent(token)) return null;

  const user =
    token.ownerModel === 'User' && token.user
      ? { ...token.user, ...(await fetchRelationsOfUser(token.user.id)) }
      : null;
  return { context: { token, user }, fetched };
};
