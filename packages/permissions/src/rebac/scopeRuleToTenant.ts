/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { hasModelColumn, hasToOneRelation } from '@inixiative/field-map';
import type { Condition } from '@inixiative/json-rules';
import { type ActionRule, orActionRules, ruleFieldEqualsValue } from '@inixiative/permissions';
import { prismaMap } from '@template/db/generated/prismaMap';
import { ownerAxisField } from '@template/db/registries/ancestorOwnerColumns';
import {
  type PolymorphicAxis,
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import type { BindableOwnerModel } from '@template/db/registries/polymorphicAxisPointsAt';
import { type ModelName, modelOfResource } from '@template/db/utils/modelNames';
import {
  axesOtherThanOwnerOf,
  relationToKindOnAxis,
} from '@template/db/utils/polymorphicAxesOtherThanOwner';
import { relationsToTenantOnParties } from '@template/db/utils/tenantRowsAbove';
import { ownPartyRelationsOf } from '@template/permissions/rebac/ownPartyCheck';
import { kindRules, rowIsThereAnd } from '@template/permissions/rebac/rebacSchemaRules';
import { fieldIs } from '@template/shared/rules';

const allowedKindsByTenantModel: Record<BindableOwnerModel, readonly BindableOwnerModel[]> = {
  User: ['User'],
  Organization: ['Organization', 'Space'],
  Space: ['Space'],
};

const axisKindGuard = (
  resource: string,
  axis: PolymorphicAxis,
  allowed: readonly BindableOwnerModel[],
): ActionRule => {
  const axisKinds = Object.keys(axis.fkMap);
  const matched = allowed.filter((kind) => axisKinds.includes(kind));
  if (!matched.length) {
    throw new Error(
      `cannot scope tenant rule for ${resource}: axis \`${axis.field}\` accepts none of ${allowed.join(', ')}`,
    );
  }
  return kindRules.ruleKindIsOneOf(resource, axis.field, matched);
};

const scopeRuleToTenantOnParty = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  model: ModelName,
  rule: ActionRule,
): ActionRule => {
  const partyRelations = ownPartyRelationsOf(tenantModel, resource, rule);
  if (!partyRelations.length) {
    throw new Error(
      `cannot scope ${tenantModel}:${tenantId} rule for ${resource}: missing own-party check`,
    );
  }
  const allowedKinds = allowedKindsByTenantModel[tenantModel];
  const axes = axesOtherThanOwnerOf(model);
  const partyGuards: ActionRule[] = partyRelations.map((partyRelation) => {
    const axis = axes.find(
      (entry) => relationToKindOnAxis(model, entry, tenantModel) === partyRelation,
    );
    if (!axis) {
      throw new Error(
        `cannot scope ${tenantModel}:${tenantId} rule for ${resource}: no axis for party relation \`${partyRelation}\``,
      );
    }
    return {
      all: [
        axisKindGuard(resource, axis, allowedKinds),
        ruleFieldEqualsValue(`${partyRelation}.id`, tenantId),
      ],
    };
  });
  return { all: [orActionRules(partyGuards), rule] };
};

type AboveGuardContext = {
  tenantId: string;
  resource: string;
  model: ModelName;
  ownerAxis: PolymorphicAxis | undefined;
};

const aboveGuardByTenantModel: Record<
  BindableOwnerModel,
  (context: AboveGuardContext) => ActionRule[]
> = {
  Space: ({ tenantId, resource, model }) => {
    if (!hasToOneRelation(prismaMap, model, 'space')) {
      throw new Error(
        `cannot scope Space:${tenantId} rule for ${resource}: missing space relation`,
      );
    }
    return [ruleFieldEqualsValue('space.id', tenantId)];
  },
  Organization: ({ tenantId, resource, model }) => {
    const branches: ActionRule[] = [
      ...(hasToOneRelation(prismaMap, model, 'organization')
        ? [ruleFieldEqualsValue('organization.id', tenantId)]
        : []),
      ...(hasToOneRelation(prismaMap, model, 'space')
        ? [ruleFieldEqualsValue('space.organization.id', tenantId)]
        : []),
    ];
    if (!branches.length) {
      throw new Error(
        `cannot scope Organization:${tenantId} rule for ${resource}: missing organization/space relation`,
      );
    }
    return [orActionRules(branches)];
  },
  User: ({ tenantId, resource, model, ownerAxis }) => {
    if (!hasToOneRelation(prismaMap, model, 'user')) {
      throw new Error(`cannot scope User:${tenantId} rule for ${resource}: missing user relation`);
    }
    const absentTenants: Condition[] = ownerAxis
      ? []
      : [
          ...(hasModelColumn(prismaMap, model, 'organizationId')
            ? [fieldIs('organizationId', null)]
            : []),
          ...(hasModelColumn(prismaMap, model, 'spaceId') ? [fieldIs('spaceId', null)] : []),
        ];
    return [
      ...(absentTenants.length ? [rowIsThereAnd('id', ...absentTenants)] : []),
      ruleFieldEqualsValue('user.id', tenantId),
    ];
  },
};

const scopeRuleToTenantAbove = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  model: ModelName,
  rule: ActionRule,
): ActionRule => {
  const ownerAxis = polymorphismConfigForModel(model)?.axes.find(
    (axis) => axis.field === ownerAxisField,
  );
  const ownerGuards = ownerAxis
    ? [axisKindGuard(resource, ownerAxis, allowedKindsByTenantModel[tenantModel])]
    : [];
  const tenantGuards = aboveGuardByTenantModel[tenantModel]({
    tenantId,
    resource,
    model,
    ownerAxis,
  });
  return { all: [...ownerGuards, ...tenantGuards, rule] };
};

/** Wrap a tenant's `ActionRule` on `resource` in the guard restricting it to records governed by that tenant. */
export const scopeRuleToTenant = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  rule: ActionRule,
): ActionRule => {
  const model = modelOfResource(resource);
  return relationsToTenantOnParties(model, tenantModel).length > 0
    ? scopeRuleToTenantOnParty(tenantModel, tenantId, resource, model, rule)
    : scopeRuleToTenantAbove(tenantModel, tenantId, resource, model, rule);
};
