/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import { hasModelColumn } from '@inixiative/field-map';
import { andWhere } from '@inixiative/json-rules';
import {
  accessorOfResource,
  type ModelName,
  modelNames,
  Prisma,
  relationsOfModel,
  resourceOfModel,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  type ActionRule,
  relationDelegationResources,
  schemaMap,
} from '@template/permissions/rebac';
import { LogScope, log } from '@template/shared/logger';
import type { Context } from 'hono';
import { isPlainObject } from 'lodash-es';
import type { AppEnv } from '#/types/appEnv';

const RESOURCES_WITH_PERMISSION_RULES = modelNames
  .filter((modelName) => hasModelColumn(prismaMap, modelName, 'permissionRules'))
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

export const fetchDistinctRowRuleShapes = async (
  c: Context<AppEnv>,
  {
    rootResource,
    rootModelName,
    delegatedResources,
    rootWhere,
  }: {
    rootResource: string;
    rootModelName: ModelName;
    delegatedResources: ReadonlySet<string>;
    rootWhere?: Record<string, unknown>;
  },
): Promise<Record<string, readonly Record<string, ActionRule>[]> | undefined> => {
  const resources = RESOURCES_WITH_PERMISSION_RULES.filter((resource) =>
    delegatedResources.has(resource),
  );
  if (resources.length === 0) return undefined;

  const db = c.get('db');
  const rootHasDelegationCycle = rootWhere
    ? hasDelegationCycleToRoot(rootModelName, rootResource, delegatedResources)
    : false;
  const shapesByResource: Record<string, readonly Record<string, ActionRule>[]> = {};

  await Promise.all(
    resources.map(async (resource) => {
      const scopedWhere =
        rootWhere && resource === rootResource && !rootHasDelegationCycle ? rootWhere : undefined;
      const where = scopedWhere
        ? andWhere([scopedWhere, { permissionRules: { not: Prisma.DbNull } }])
        : { permissionRules: { not: Prisma.DbNull } };
      const rows = (await db.delegate(accessorOfResource(resource)).findMany({
        where,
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
