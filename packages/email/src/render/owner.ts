/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import type { Condition } from '@inixiative/json-rules';
import type { EmailOwnerModel } from '@template/db/generated/client/enums';
import { equalsSuppliedBind } from '@template/db/registries/equalsSuppliedBind';
import { partyIs } from '@template/db/registries/partyConditions';
import {
  BIND_NAME_BY_OWNER_MODEL,
  BINDABLE_OWNER_MODELS,
  ownerKindsTheArmIdentifies,
  polymorphicFkColumns,
} from '@template/db/registries/polymorphicAxisPointsAt';
import {
  type OwnerIdsByModel,
  wherePolymorphicPartyIsOneOf,
} from '@template/db/registries/wherePolymorphicPartyIsOneOf';
import type { OwnerScope } from '@template/email/render/types';
import type { EmailLensOwner } from '@template/email/rules/scopeEmailLens';
import {
  emailOwnerCascade,
  emailOwnerHasOptionalChildInheritance,
  emailTierRequiresInheritToSpaces,
  parentEmailOwner,
} from '@template/shared/email';
import { fieldIs, notDeleted } from '@template/shared/rules';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';

export {
  emailOwnerCascade as ownerCascade,
  emailOwnerHasOptionalChildInheritance as ownerTierHasOptionalChildInheritance,
  emailTierRequiresInheritToSpaces as tierRequiresInheritToSpaces,
  parentEmailOwner as parentOwner,
};

export type EmailOwnedModel = 'EmailTemplate' | 'EmailComponent';

const tierOwnerIdsByModel = (
  model: EmailOwnedModel,
  ctx: EmailOwnerRef,
  tier: EmailOwnerModel,
): OwnerIdsByModel => {
  const identified = ownerKindsTheArmIdentifies(model, 'ownerModel', tier).map(({ kind }) => kind);
  const carried = polymorphicFkColumns(model, 'ownerModel', tier);
  const kinds = BINDABLE_OWNER_MODELS.filter(
    (kind) => identified.includes(kind) || !carried.includes(BIND_NAME_BY_OWNER_MODEL[kind]),
  );
  return recordFromKeys(kinds, (kind) =>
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
  ...wherePolymorphicPartyIsOneOf(model, 'ownerModel', [
    { ownerIdsByModel: tierOwnerIdsByModel(model, ctx, tier) },
  ]),
  ...(emailTierRequiresInheritToSpaces(tier, ctx.ownerModel) && { inheritToSpaces: true }),
});

export const fetchersPerOwnerTier = <T>(
  ctx: OwnerScope,
  build: (tier: EmailOwnerModel) => Promise<T>,
): (() => Promise<T>)[] => emailOwnerCascade(ctx.ownerModel).map((tier) => () => build(tier));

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

export const ownerScopeKey = (scope: OwnerScope): string =>
  `${scope.ownerModel}:${scope.organizationId ?? ''}:${scope.spaceId ?? ''}:${scope.userId ?? ''}:${scope.locale}`;

export const ownerScopeOfRow = (row: EmailOwnerRef & { locale: string }): OwnerScope => ({
  ownerModel: row.ownerModel,
  organizationId: row.organizationId,
  spaceId: row.spaceId,
  userId: row.userId,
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

export const ownerCascadeBindCondition: Condition = {
  all: [
    notDeleted,
    {
      any: [
        partyIs('owner', 'default'),
        { all: [partyIs('owner', 'User'), equalsSuppliedBind('userId', 'cascadeUserId')] },
        {
          all: [
            partyIs('owner', 'Organization'),
            equalsSuppliedBind('organizationId', 'cascadeOrganizationId'),
          ],
        },
        {
          all: [
            partyIs('owner', 'Organization'),
            equalsSuppliedBind('organizationId', 'cascadeInheritedOrganizationId'),
            fieldIs('inheritToSpaces', true),
          ],
        },
        { all: [partyIs('owner', 'Space'), equalsSuppliedBind('spaceId', 'cascadeSpaceId')] },
        {
          all: [
            partyIs('owner', 'OrganizationUser'),
            equalsSuppliedBind('organizationId', 'cascadeOrganizationUserOrganizationId'),
            equalsSuppliedBind('userId', 'cascadeOrganizationUserUserId'),
          ],
        },
        {
          all: [
            partyIs('owner', 'SpaceUser'),
            equalsSuppliedBind('spaceId', 'cascadeSpaceUserSpaceId'),
            equalsSuppliedBind('userId', 'cascadeSpaceUserUserId'),
          ],
        },
      ],
    },
  ],
};

export const emailCascadeBindings = (owner: EmailOwnerRef): Record<string, string> => {
  const bindings: Record<string, string> = {};
  for (const tier of emailOwnerCascade(owner.ownerModel)) {
    if (tier === 'User' && owner.userId) bindings.cascadeUserId = owner.userId;
    if (tier === 'Organization' && owner.organizationId) {
      if (emailTierRequiresInheritToSpaces(tier, owner.ownerModel)) {
        bindings.cascadeInheritedOrganizationId = owner.organizationId;
      } else {
        bindings.cascadeOrganizationId = owner.organizationId;
      }
    }
    if (tier === 'Space' && owner.spaceId) bindings.cascadeSpaceId = owner.spaceId;
    if (tier === 'OrganizationUser' && owner.organizationId && owner.userId) {
      bindings.cascadeOrganizationUserOrganizationId = owner.organizationId;
      bindings.cascadeOrganizationUserUserId = owner.userId;
    }
    if (tier === 'SpaceUser' && owner.spaceId && owner.userId) {
      bindings.cascadeSpaceUserSpaceId = owner.spaceId;
      bindings.cascadeSpaceUserUserId = owner.userId;
    }
  }
  return bindings;
};
