/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { hasColumn as fieldHasColumn, fieldOf } from '@inixiative/field-map';
import type { Condition } from '@inixiative/json-rules';
import type { ActionRule } from '@inixiative/permissions';
import { prismaMap } from '@template/db/generated/prismaMap';
import { ownerAxisField } from '@template/db/registries/carriedOwnerKeys';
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
import { relationsToTenantOnSides } from '@template/db/utils/tenantRowsAbove';
import { ownSideRelationsOf } from '@template/permissions/rebac/ownSideCheck';
import { isNull, kindRules, rowIsThereAnd } from '@template/permissions/rebac/rebacSchemaRules';
import { fieldIs } from '@template/permissions/transitions/utils';

const hasToOneRelation = (model: ModelName, name: string): boolean => {
  const field = fieldOf(prismaMap, model, name);
  return Boolean(field && field.kind === 'object' && !field.isList);
};

const hasModelColumn = (model: ModelName, name: string): boolean => {
  const field = fieldOf(prismaMap, model, name);
  return Boolean(field && fieldHasColumn(field));
};

const ruleFieldEqualsId = (field: string, tenantId: string): ActionRule => ({
  rule: fieldIs(field, tenantId),
});

const allowedKindsForTenant = (tenantModel: BindableOwnerModel): readonly BindableOwnerModel[] =>
  tenantModel === 'Organization' ? ['Organization', 'Space'] : [tenantModel];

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
  return kindRules.ruleKindIsOneOf(resource, axis.field, [...matched]);
};

const scopeRuleToTenantOnSide = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  model: ModelName,
  rule: ActionRule,
): ActionRule => {
  const sideRelations = ownSideRelationsOf(tenantModel, resource, rule);
  if (!sideRelations.length) {
    throw new Error(
      `cannot scope ${tenantModel}:${tenantId} rule for ${resource}: missing own-side check`,
    );
  }
  const allowedKinds = allowedKindsForTenant(tenantModel);
  const axes = axesOtherThanOwnerOf(model);
  const sideGuards: ActionRule[] = sideRelations.map((sideRelation) => {
    const axis = axes.find(
      (entry) => relationToKindOnAxis(model, entry, tenantModel) === sideRelation,
    );
    if (!axis) {
      throw new Error(
        `cannot scope ${tenantModel}:${tenantId} rule for ${resource}: no axis for side relation \`${sideRelation}\``,
      );
    }
    return {
      all: [
        axisKindGuard(resource, axis, allowedKinds),
        ruleFieldEqualsId(`${sideRelation}.id`, tenantId),
      ],
    };
  });
  const [onlySideGuard] = sideGuards;
  const sideGuard: ActionRule =
    sideGuards.length === 1 && onlySideGuard ? onlySideGuard : { any: sideGuards };
  return { all: [sideGuard, rule] };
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
    ? [axisKindGuard(resource, ownerAxis, allowedKindsForTenant(tenantModel))]
    : [];

  if (tenantModel === 'Space') {
    if (!hasToOneRelation(model, 'space')) {
      throw new Error(
        `cannot scope Space:${tenantId} rule for ${resource}: missing space relation`,
      );
    }
    return { all: [...ownerGuards, ruleFieldEqualsId('space.id', tenantId), rule] };
  }

  if (tenantModel === 'Organization') {
    const branches: ActionRule[] = [
      ...(hasToOneRelation(model, 'organization')
        ? [ruleFieldEqualsId('organization.id', tenantId)]
        : []),
      ...(hasToOneRelation(model, 'space')
        ? [ruleFieldEqualsId('space.organization.id', tenantId)]
        : []),
    ];
    const [onlyBranch] = branches;
    if (!onlyBranch) {
      throw new Error(
        `cannot scope Organization:${tenantId} rule for ${resource}: missing organization/space relation`,
      );
    }
    const organizationGuard: ActionRule = branches.length === 1 ? onlyBranch : { any: branches };
    return { all: [...ownerGuards, organizationGuard, rule] };
  }

  if (!hasToOneRelation(model, 'user')) {
    throw new Error(`cannot scope User:${tenantId} rule for ${resource}: missing user relation`);
  }
  if (ownerAxis) {
    return { all: [...ownerGuards, ruleFieldEqualsId('user.id', tenantId), rule] };
  }

  const absentTenants: Condition[] = [
    ...(hasModelColumn(model, 'organizationId') ? [isNull('organizationId')] : []),
    ...(hasModelColumn(model, 'spaceId') ? [isNull('spaceId')] : []),
  ];
  const userGuard: ActionRule = absentTenants.length
    ? rowIsThereAnd('id', fieldIs('user.id', tenantId), ...absentTenants)
    : ruleFieldEqualsId('user.id', tenantId);
  return { all: [userGuard, rule] };
};

/** Wrap a tenant's `ActionRule` on `resource` in the guard restricting it to records governed by that tenant. */
export const scopeRuleToTenant = (
  tenantModel: BindableOwnerModel,
  tenantId: string,
  resource: string,
  rule: ActionRule,
): ActionRule => {
  const model = modelOfResource(resource);
  return relationsToTenantOnSides(model, tenantModel).length > 0
    ? scopeRuleToTenantOnSide(tenantModel, tenantId, resource, model, rule)
    : scopeRuleToTenantAbove(tenantModel, tenantId, resource, model, rule);
};
