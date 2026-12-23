/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { EmailOwnerModel } from '@template/db/generated/client/enums';
import {
  BIND_NAME_BY_OWNER_MODEL,
  BINDABLE_OWNER_MODELS,
  ownerKindsTheArmIdentifies,
  polymorphicKeyColumns,
} from '@template/db/registries/polymorphicAxisPointsAt';
import {
  type OwnerKeys,
  wherePolymorphicSideIsOneOf,
} from '@template/db/registries/wherePolymorphicSideIsOneOf';
import type { OwnerScope } from '@template/email/render/types';
import type { EmailLensOwner } from '@template/email/rules/scopeEmailLens';
import { keyBy, mapValues } from 'lodash-es';

export const parentOwner = (owner: EmailOwnerModel): EmailOwnerModel | null => {
  switch (owner) {
    case 'SpaceUser':
      return 'OrganizationUser';
    case 'OrganizationUser':
      return 'User';
    case 'User':
      return 'default';
    case 'Space':
      return 'Organization';
    case 'Organization':
    case 'admin':
      return 'default';
    default:
      return null;
  }
};

export const ownerCascade = (owner: EmailOwnerModel): EmailOwnerModel[] => {
  const chain: EmailOwnerModel[] = [owner];
  for (let parent = parentOwner(owner); parent; parent = parentOwner(parent)) chain.push(parent);
  return chain;
};

export type EmailOwnedModel = 'EmailTemplate' | 'EmailComponent';

export const tierRequiresInheritToSpaces = (
  parentTier: EmailOwnerModel,
  childTier: EmailOwnerModel,
): boolean => parentTier === 'Organization' && childTier === 'Space';

export const ownerTierHasOptionalChildInheritance = (ownerModel: EmailOwnerModel): boolean =>
  Object.values(EmailOwnerModel).some((tier) => tierRequiresInheritToSpaces(ownerModel, tier));

const tierOwnerKeys = (
  model: EmailOwnedModel,
  ctx: EmailOwnerRef,
  tier: EmailOwnerModel,
): OwnerKeys => {
  const identified = ownerKindsTheArmIdentifies(model, 'ownerModel', tier).map(({ kind }) => kind);
  const carried = polymorphicKeyColumns(model, 'ownerModel', tier);
  const kinds = BINDABLE_OWNER_MODELS.filter(
    (kind) => identified.includes(kind) || !carried.includes(BIND_NAME_BY_OWNER_MODEL[kind]),
  );
  return mapValues(keyBy(kinds), (kind) =>
    identified.includes(kind) ? (ctx[BIND_NAME_BY_OWNER_MODEL[kind]] ?? null) : null,
  );
};

export const ownerWhere = (
  model: EmailOwnedModel,
  ctx: OwnerScope,
  tier: EmailOwnerModel = ctx.ownerModel,
) => ({ locale: ctx.locale, ...ownerTierWhere(model, ctx, tier) });

export const ownerTierWhere = (
  model: EmailOwnedModel,
  ctx: EmailOwnerRef,
  tier: EmailOwnerModel = ctx.ownerModel,
) => ({
  ownerModel: tier,
  ...wherePolymorphicSideIsOneOf(model, 'ownerModel', [
    { ownerKeys: tierOwnerKeys(model, ctx, tier) },
  ]),
  ...(tierRequiresInheritToSpaces(tier, ctx.ownerModel) && { inheritToSpaces: true }),
});

export const fetchersPerOwnerTier = <T>(
  ctx: OwnerScope,
  build: (tier: EmailOwnerModel) => Promise<T>,
): (() => Promise<T>)[] => ownerCascade(ctx.ownerModel).map((tier) => () => build(tier));

export const fetchFirstNonEmptyResult = async <T>(
  lookups: (() => Promise<T | null | undefined>)[],
): Promise<T | null> => {
  for (const lookup of lookups) {
    const result = await lookup();
    if (result) return result;
  }
  return null;
};

export const EMAIL_OWNER_FIELDS = ['ownerModel', 'organizationId', 'spaceId', 'userId'] as const;

export type EmailOwnerRef = Pick<
  OwnerScope,
  'ownerModel' | 'organizationId' | 'spaceId' | 'userId'
>;

export const emailOwnerRefOf = (row: EmailOwnerRef): EmailOwnerRef => ({
  ownerModel: row.ownerModel,
  organizationId: row.organizationId,
  spaceId: row.spaceId,
  userId: row.userId,
});

export const isAncestorOrSameEmailOwner = (
  ancestor: EmailOwnerRef,
  descendant: EmailOwnerRef,
): boolean => {
  if (!ownerCascade(descendant.ownerModel).includes(ancestor.ownerModel)) return false;
  return polymorphicKeyColumns('EmailComponent', 'ownerModel', ancestor.ownerModel).every(
    (column) =>
      ancestor[column as keyof EmailOwnerRef] === descendant[column as keyof EmailOwnerRef],
  );
};

export const ownerScopeKey = (scope: OwnerScope): string =>
  `${scope.ownerModel}:${scope.organizationId ?? ''}:${scope.spaceId ?? ''}:${scope.userId ?? ''}:${scope.locale}`;

export const ownerScopeOfRow = (row: EmailOwnerRef & { locale: string }): OwnerScope => ({
  ...emailOwnerRefOf(row),
  locale: row.locale,
});

export const emailLensOwnerOf = (owner: EmailOwnerRef): EmailLensOwner => {
  switch (owner.ownerModel) {
    case 'Organization':
      return owner.organizationId
        ? { ownerModel: 'Organization', ownerId: owner.organizationId }
        : null;
    case 'Space':
      return owner.spaceId
        ? { ownerModel: 'Space', ownerId: owner.spaceId, organizationId: owner.organizationId }
        : null;
    case 'User':
    case 'OrganizationUser':
    case 'SpaceUser':
      return owner.userId ? { ownerModel: 'User', ownerId: owner.userId } : null;
    default:
      return null;
  }
};
