/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import { andWhere, executePrismaPlan, toPrisma } from '@inixiative/json-rules';
import { type AccessorName, resourceOfModel, toModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  type ActionRule,
  type AdditionalRules,
  makeAdmittedRecords,
  relationDelegationResources,
  schemaMap,
} from '@template/permissions/rebac';
import { scopedTenantPermissionRules } from '@template/permissions/rebac/scopedTenantPermissionRules';
import { LogScope, log } from '@template/shared/logger';
import { undefinedIfEmpty } from '@template/shared/utils/undefinedIfEmpty';
import { isEmptyObject } from 'es-toolkit';
import type { Context } from 'hono';
import { pseudoRecordOfSubmodel } from '#/lib/permissions/pseudoRecordOfSubmodel';
import { fetchDistinctRowRuleShapes } from '#/lib/prisma/admittedRecords/fetchDistinctRowRuleShapes';
import { fetchTenantPermissionRulesRows } from '#/lib/prisma/admittedRecords/fetchTenantPermissionRulesRows';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import type { AppEnv } from '#/types/appEnv';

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
  rootWhere?: Record<string, unknown>;
};

export const fetchAdmittedRecordsWhere = async (
  c: Context<AppEnv>,
  model: AccessorName,
  actionOrRule: ActionRule = 'read',
  options?: AdmittedRecordsWhereOptions,
): Promise<Record<string, unknown>> => {
  const permix = c.get('permix');
  const rootModelName = toModelName(model);
  const rootResource = resourceOfModel(rootModelName);
  const rootWhere = undefinedIfEmpty(options?.rootWhere);

  let additionalRules: AdditionalRules | undefined;
  let rowRuleShapes: Record<string, readonly Record<string, ActionRule>[]> | undefined;
  if (!permix.isSuperadmin()) {
    const delegatedResources = relationDelegationResources(schemaMap, rootResource, actionOrRule);
    const [tenants, fetchedRowRuleShapes] = await Promise.all([
      fetchTenantPermissionRulesRows(c, delegatedResources),
      fetchDistinctRowRuleShapes(c, {
        rootResource,
        rootModelName,
        delegatedResources,
        rootWhere,
      }),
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
      if (!isEmptyObject(scopedRules)) additionalRules = scopedRules;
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
  return rootWhere ? andWhere([rootWhere, reflectedWhere]) : reflectedWhere;
};

export const fetchSubmodelAdmittedRecordsWhere = async (
  c: Context<AppEnv>,
  actionOrRule: ActionRule = 'read',
): Promise<Record<string, unknown>> => {
  const { submodel } = pseudoRecordOfSubmodel(c);
  return fetchAdmittedRecordsWhere(c, submodel, actionOrRule, {
    rootWhere: submodelOwnerWhere(c),
  });
};
