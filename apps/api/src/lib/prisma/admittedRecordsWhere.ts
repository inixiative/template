/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import { fieldOf, separatedKey } from '@inixiative/field-map';
import { andWhere, executePrismaPlan, toPrisma } from '@inixiative/json-rules';
import {
  type AccessorName,
  accessorOfResource,
  type ModelName,
  modelNames,
  Prisma,
  relationsOfModel,
  resourceOfModel,
  toAccessor,
  toModelName,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { auditActorContext } from '@template/db/lib/auditActorContext';
import {
  BIND_NAME_BY_OWNER_MODEL,
  type BindableOwnerModel,
} from '@template/db/registries/polymorphicAxisPointsAt';
import {
  type ActionRule,
  makeAdmittedRecords,
  relationDelegationResources,
  schemaMap,
} from '@template/permissions/rebac';
import {
  scopedTenantPermissionRules,
  type TenantPermissionRulesRow,
} from '@template/permissions/rebac/tenantPermissionRules';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';
import { LogScope, log } from '@template/shared/logger';
import type { Context } from 'hono';
import { isPlainObject } from 'lodash-es';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import type { AppEnv } from '#/types/appEnv';

const TENANT_MODELS = Object.keys(BIND_NAME_BY_OWNER_MODEL) as BindableOwnerModel[];

const RESOURCES_WITH_PERMISSION_RULES = modelNames
  .filter((modelName) => fieldOf(prismaMap, modelName, 'permissionRules') !== undefined)
  .map((modelName) => resourceOfModel(modelName));

const hasDelegationCycleToRoot = (
  rootModelName: ModelName,
  rootResource: string,
  delegatedResources: ReadonlySet<string>,
): boolean =>
  relationsOfModel(rootModelName).some((relation) => relation.targetModel === rootModelName) ||
  [...delegatedResources].some(
    (resource) =>
      resource !== rootResource &&
      relationDelegationResources(schemaMap, resource).has(rootResource),
  );

type RequestReflectionCache = {
  db: object;
  tenantPermissionRulesRowsByKey: Map<string, Promise<TenantPermissionRulesRow[]>>;
};

const requestReflectionCaches = new WeakMap<Context<AppEnv>, RequestReflectionCache>();

const requestReflectionCacheOf = (c: Context<AppEnv>): RequestReflectionCache => {
  const client = c.get('db');
  const existing = requestReflectionCaches.get(c);
  if (existing && existing.db === client) return existing;
  const cache: RequestReflectionCache = {
    db: client,
    tenantPermissionRulesRowsByKey: new Map(),
  };
  requestReflectionCaches.set(c, cache);
  return cache;
};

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
  /**
   * Optional Prisma `where` already ANDed onto the root `model` (e.g. `submodelOwnerWhere(c)`),
   * used to scope root-only `permissionRules` distinct shape reads on acyclic models.
   */
  rootWhere?: Record<string, unknown>;
};

const fetchTenantsWithPermissionRules = async (
  c: Context<AppEnv>,
  tenantModels: readonly BindableOwnerModel[],
): Promise<TenantPermissionRulesRow[]> => {
  if (tenantModels.length === 0) return [];
  const db = c.get('db');
  const fetchModelRows = (tenantModel: BindableOwnerModel): Promise<TenantPermissionRulesRow[]> =>
    (
      db.delegate(toAccessor(tenantModel)).findMany({
        where: { tenantPermissionRules: { not: Prisma.DbNull } },
        select: { id: true, tenantPermissionRules: true },
      }) as Promise<{ id: string; tenantPermissionRules: unknown }[]>
    ).then((rows) => rows.map((row) => ({ model: tenantModel, ...row })));

  if (db.isInTxn()) {
    const perTenantModel = await Promise.all(tenantModels.map(fetchModelRows));
    return perTenantModel.flat();
  }

  const { tenantPermissionRulesRowsByKey } = requestReflectionCacheOf(c);
  const deletedScopeKey = auditActorContext.includesDeleted() ? 'withDeleted' : 'withoutDeleted';
  const perTenantModel = await Promise.all(
    tenantModels.map((tenantModel) => {
      const cacheKey = separatedKey(deletedScopeKey, tenantModel);
      let pending = tenantPermissionRulesRowsByKey.get(cacheKey);
      if (!pending) {
        pending = fetchModelRows(tenantModel).catch((error) => {
          tenantPermissionRulesRowsByKey.delete(cacheKey);
          throw error;
        });
        tenantPermissionRulesRowsByKey.set(cacheKey, pending);
      }
      return pending;
    }),
  );
  return perTenantModel.flat();
};

const fetchDistinctRowRuleShapes = async (
  c: Context<AppEnv>,
  resources: readonly string[],
  rootResource: string,
  rootModelName: ModelName,
  delegatedResources: ReadonlySet<string>,
  rootWhere?: Record<string, unknown>,
): Promise<Record<string, readonly Record<string, ActionRule>[]> | undefined> => {
  if (resources.length === 0) return undefined;

  const db = c.get('db');
  const hasRootWhere = Boolean(rootWhere && Object.keys(rootWhere).length > 0);
  const rootHasDelegationCycle = hasRootWhere
    ? hasDelegationCycleToRoot(rootModelName, rootResource, delegatedResources)
    : false;
  const shapesByResource: Record<string, readonly Record<string, ActionRule>[]> = {};
  await Promise.all(
    resources.map(async (resource) => {
      const scopedWhere =
        hasRootWhere && resource === rootResource && !rootHasDelegationCycle
          ? rootWhere
          : undefined;
      const where = scopedWhere
        ? andWhere([scopedWhere, { permissionRules: { not: Prisma.DbNull } }])
        : { permissionRules: { not: Prisma.DbNull } };
      const rows = (await db.delegate(accessorOfResource(resource)).findMany({
        where,
        select: { permissionRules: true },
        distinct: ['permissionRules'],
      })) as { permissionRules: unknown }[];
      shapesByResource[resource] = rows
        .map((row) => row.permissionRules)
        .filter((value): value is Record<string, ActionRule> => isPlainObject(value));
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
  const rootModelName = toModelName(model);
  const rootResource = resourceOfModel(rootModelName);

  let additionalRules: ReturnType<typeof scopedTenantPermissionRules> | undefined;
  let rowRuleShapes: Record<string, readonly Record<string, ActionRule>[]> | undefined;
  if (!permix.isSuperadmin()) {
    const delegatedResources = relationDelegationResources(schemaMap, rootResource, actionOrRule);
    const tenantModels = TENANT_MODELS.filter((tenantModel) =>
      [...delegatedResources].some(
        (resource) => actionsTenantMayExtend(tenantModel, resource).length > 0,
      ),
    );
    const rowRuleResources = RESOURCES_WITH_PERMISSION_RULES.filter((resource) =>
      delegatedResources.has(resource),
    );
    const [tenants, fetchedRowRuleShapes] = await Promise.all([
      fetchTenantsWithPermissionRules(c, tenantModels),
      fetchDistinctRowRuleShapes(
        c,
        rowRuleResources,
        rootResource,
        rootModelName,
        delegatedResources,
        options?.rootWhere,
      ),
    ]);
    rowRuleShapes = fetchedRowRuleShapes;
    if (tenants.length > 0) {
      const scopedRules = scopedTenantPermissionRules(tenants, {
        schemaMap,
        resources: delegatedResources,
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

  const plan = toPrisma(condition, { map: prismaMap, model: rootModelName });
  const reflectedWhere = await executePrismaPlan(
    plan,
    c.get('db') as unknown as Record<string, object>,
  );
  return options?.rootWhere && Object.keys(options.rootWhere).length > 0
    ? andWhere([options.rootWhere, reflectedWhere])
    : reflectedWhere;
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
  return fetchAdmittedRecordsWhere(c, submodel, actionOrRule, {
    rootWhere: submodelOwnerWhere(c),
  });
};
