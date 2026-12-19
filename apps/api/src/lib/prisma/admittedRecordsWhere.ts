/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import { hasModelColumn } from '@inixiative/field-map';
import { andWhere, executePrismaPlan, toPrisma } from '@inixiative/json-rules';
import {
  type AccessorName,
  accessorOfResource,
  modelNames,
  Prisma,
  resourceOfModel,
  toAccessor,
  toModelName,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  BINDABLE_OWNER_MODELS,
  type BindableOwnerModel,
} from '@template/db/registries/polymorphicAxisPointsAt';
import {
  type ActionRule,
  type AdditionalRules,
  makeAdmittedRecords,
  relationDelegationResources,
  schemaMap,
} from '@template/permissions/rebac';
import {
  scopedTenantPermissionRules,
  type TenantPermissionRulesRow,
} from '@template/permissions/rebac/scopedTenantPermissionRules';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';
import { LogScope, log } from '@template/shared/logger';
import type { Context } from 'hono';
import { isPlainObject } from 'lodash-es';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import type { AppEnv } from '#/types/appEnv';

const RESOURCES_WITH_PERMISSION_RULES = modelNames
  .filter((modelName) => hasModelColumn(prismaMap, modelName, 'permissionRules'))
  .map((modelName) => resourceOfModel(modelName));

const reflectAdmittedRecords = makeAdmittedRecords(schemaMap, {
  onInvalidStoredRule: ({ resource, action, source, error }) => {
    log.warn(
      `Quarantined invalid stored permission rule on ${resource}.${action} (${source}): ${error.message}`,
      LogScope.auth,
    );
  },
});

export type AdmittedRecordsWhereOptions = {
  bridgeData?: Record<string, Record<string, unknown>[]>;
};

const fetchTenantsWithPermissionRules = async (
  c: Context<AppEnv>,
  tenantModels: readonly BindableOwnerModel[],
): Promise<TenantPermissionRulesRow[]> => {
  if (tenantModels.length === 0) return [];
  const db = c.get('db');
  const perTenantModel = await Promise.all(
    tenantModels.map(async (tenantModel) => {
      const rows = (await db.delegate(toAccessor(tenantModel)).findMany({
        where: { tenantPermissionRules: { not: Prisma.DbNull } },
        select: { id: true, tenantPermissionRules: true },
        orderBy: { id: 'asc' },
      })) as { id: string; tenantPermissionRules: unknown }[];
      return rows.map((row) => ({ model: tenantModel, ...row }));
    }),
  );
  return perTenantModel.flat();
};

const fetchDistinctRowRuleShapes = async (
  c: Context<AppEnv>,
  resources: readonly string[],
): Promise<Record<string, readonly Record<string, ActionRule>[]> | undefined> => {
  if (resources.length === 0) return undefined;

  const db = c.get('db');
  const shapesByResource: Record<string, readonly Record<string, ActionRule>[]> = {};
  await Promise.all(
    resources.map(async (resource) => {
      const rows = (await db.delegate(accessorOfResource(resource)).findMany({
        where: { permissionRules: { not: Prisma.DbNull } },
        select: { permissionRules: true },
        distinct: ['permissionRules'],
      })) as { permissionRules: unknown }[];
      const shapesForResource: Record<string, ActionRule>[] = [];
      for (const row of rows) {
        if (isPlainObject(row.permissionRules)) {
          shapesForResource.push(row.permissionRules as Record<string, ActionRule>);
        } else if (row.permissionRules != null) {
          log.warn(
            `Quarantined malformed stored permissionRules on ${resource}: must be a plain object`,
            LogScope.auth,
          );
        }
      }
      shapesByResource[resource] = shapesForResource;
    }),
  );
  return shapesByResource;
};

/**
 * Reflect `actionOrRule` for the request's actor (`permix`) on `model` into a Prisma `where`
 * predicate via `@inixiative/permissions` `makeRebacAdmittedRecords` + `@inixiative/json-rules`
 * `toPrisma` + `executePrismaPlan`.
 */
export const fetchAdmittedRecordsWhere = async (
  c: Context<AppEnv>,
  model: AccessorName,
  actionOrRule: ActionRule = 'read',
  options?: AdmittedRecordsWhereOptions,
): Promise<Record<string, unknown>> => {
  const permix = c.get('permix');

  let additionalRules: AdditionalRules | undefined;
  let rowRuleShapes: Record<string, readonly Record<string, ActionRule>[]> | undefined;
  if (!permix.isSuperadmin()) {
    const delegatedResources = relationDelegationResources(
      schemaMap,
      resourceOfModel(model),
      actionOrRule,
    );
    const tenantModels = BINDABLE_OWNER_MODELS.filter((tenantModel) =>
      [...delegatedResources].some(
        (resource) => actionsTenantMayExtend(tenantModel, resource).length > 0,
      ),
    );
    const rowRuleResources = RESOURCES_WITH_PERMISSION_RULES.filter((resource) =>
      delegatedResources.has(resource),
    );
    const [tenants, fetchedRowRuleShapes] = await Promise.all([
      fetchTenantsWithPermissionRules(c, tenantModels),
      fetchDistinctRowRuleShapes(c, rowRuleResources),
    ]);
    rowRuleShapes = fetchedRowRuleShapes;
    if (tenants.length > 0) {
      const bindings = tenants.flatMap((tenant) =>
        [...delegatedResources].map((resource) => ({ tenant, resource })),
      );
      const scopedRules = scopedTenantPermissionRules(bindings, {
        schemaMap,
        rowRuleShapes,
        onInvalidTenantPermissionRule: ({ tenantModel, tenantId, resource, action, message }) => {
          log.warn(
            `Quarantined invalid tenant permission rule on ${tenantModel}:${tenantId} for ${resource}.${action}: ${message}`,
            LogScope.auth,
          );
        },
      });
      if (Object.keys(scopedRules).length > 0) additionalRules = scopedRules;
    }
  }

  const condition = reflectAdmittedRecords(permix, model, actionOrRule, {
    ...(options?.bridgeData ? { bridgeData: options.bridgeData } : {}),
    ...(additionalRules ? { additionalRules } : {}),
    ...(rowRuleShapes ? { rowRuleShapes } : {}),
  });

  const plan = toPrisma(condition, { map: prismaMap, model: toModelName(model) });
  return executePrismaPlan(plan, c.get('db') as unknown as Record<string, object>);
};

/**
 * Combine `submodelOwnerWhere(c)` with reflected authorization (`fetchAdmittedRecordsWhere`) for
 * owner-scoped submodel list routes (e.g. `/organization/:id/projects`, `/spaceUser/:id/artifacts`).
 */
export const fetchSubmodelAdmittedRecordsWhere = async (
  c: Context<AppEnv>,
  actionOrRule: ActionRule = 'read',
): Promise<Record<string, unknown>> => {
  const { submodel } = pseudoRecordOfSubmodel(c);
  const ownerWhere = submodelOwnerWhere(c);
  const admittedWhere = await fetchAdmittedRecordsWhere(c, submodel, actionOrRule);
  return andWhere([ownerWhere, admittedWhere]);
};
