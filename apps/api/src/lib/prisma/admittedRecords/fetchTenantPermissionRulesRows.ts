/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz, primitive:caching
 */
import { cacheKey, db, fetchThroughCache, Prisma, toAccessor } from '@template/db';
import { auditActorContext } from '@template/db/lib/auditActorContext';
import {
  BINDABLE_OWNER_MODELS,
  type BindableOwnerModel,
} from '@template/db/registries/polymorphicAxisPointsAt';
import type { TenantPermissionRulesRow } from '@template/permissions/rebac/scopedTenantPermissionRules';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';

const TENANT_PERMISSION_RULES_CACHE_TTL = 60 * 5;

export const tenantPermissionRulesCacheKey = (tenantModel: BindableOwnerModel): string =>
  cacheKey(tenantModel, 'all', ['tenantPermissionRules']);

export const fetchTenantPermissionRulesRows = async (
  delegatedResources: ReadonlySet<string>,
): Promise<TenantPermissionRulesRow[]> => {
  const tenantModels = BINDABLE_OWNER_MODELS.filter((tenantModel) =>
    [...delegatedResources].some(
      (resource) => actionsTenantMayExtend(tenantModel, resource).length > 0,
    ),
  );
  if (tenantModels.length === 0) return [];

  const fetchRows = (tenantModel: BindableOwnerModel): Promise<TenantPermissionRulesRow[]> =>
    (
      db.delegate(toAccessor(tenantModel)).findMany({
        where: { tenantPermissionRules: { not: Prisma.DbNull } },
        select: { id: true, tenantPermissionRules: true },
        orderBy: { id: 'asc' },
      }) as Promise<{ id: string; tenantPermissionRules: unknown }[]>
    ).then((rows) => rows.map((row) => ({ model: tenantModel, ...row })));

  const includesDeleted = auditActorContext.includesDeleted();
  const perTenantModel = await Promise.all(
    tenantModels.map((tenantModel) =>
      includesDeleted
        ? fetchRows(tenantModel)
        : fetchThroughCache(
            tenantPermissionRulesCacheKey(tenantModel),
            () => fetchRows(tenantModel),
            TENANT_PERMISSION_RULES_CACHE_TTL,
          ),
    ),
  );
  return perTenantModel.flat();
};
