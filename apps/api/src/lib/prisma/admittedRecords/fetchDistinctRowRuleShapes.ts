/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import { andWhere } from '@inixiative/json-rules';
import {
  accessorOfResource,
  db,
  type ModelName,
  PERMISSION_RULES_MODELS,
  Prisma,
  relationsOfModel,
  resourceOfModel,
} from '@template/db';
import {
  type ActionRule,
  relationDelegationResources,
  schemaMap,
} from '@template/permissions/rebac';
import { LogScope, log } from '@template/shared/logger';
import { isPlainObject } from 'es-toolkit';

const RESOURCES_WITH_PERMISSION_RULES = PERMISSION_RULES_MODELS.map(resourceOfModel);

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

export const fetchDistinctRowRuleShapes = async ({
  rootResource,
  rootModelName,
  delegatedResources,
  rootWhere,
}: {
  rootResource: string;
  rootModelName: ModelName;
  delegatedResources: ReadonlySet<string>;
  rootWhere?: Record<string, unknown>;
}): Promise<Record<string, readonly Record<string, ActionRule>[]> | undefined> => {
  const resources = RESOURCES_WITH_PERMISSION_RULES.filter((resource) =>
    delegatedResources.has(resource),
  );
  if (resources.length === 0) return undefined;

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
