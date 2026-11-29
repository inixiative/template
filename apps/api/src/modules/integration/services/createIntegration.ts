/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses primitive:authz, infrastructure:prisma, infrastructure:redis
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { db, type EntitlementInput, type Prisma, polymorphicKeyColumns } from '@template/db';
import type { Integration } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions';
import { isIntegrationOnePer } from '@template/shared/integrations/integrationOnePer';
import { omit, pick } from 'lodash-es';
import { changeEntitlements } from '#/lib/permissions/changeEntitlements';
import { fetchOnePerOwnerRowForUpdate } from '#/modules/integration/services/fetchOnePerOwnerRowForUpdate';
import { validateIntegrationConfiguration } from '#/modules/integration/validations/validateIntegrationConfiguration';
import { validateIntegrationRole } from '#/modules/integration/validations/validateIntegrationRole';
import { findOrCreateIntegrationFamily } from '#/modules/integrationFamily/services/findOrCreateIntegrationFamily';

type IntegrationCreate = Prisma.IntegrationUncheckedCreateInput & {
  entitlements?: EntitlementInput[];
};

export const createIntegration = (
  writer: Permix,
  { entitlements = [], ...input }: IntegrationCreate,
) =>
  db.txn(async () => {
    validateIntegrationConfiguration(input);
    await validateIntegrationRole(writer, input);

    const catalogIntegrationFamily = findProvider(input.provider)?.integrationFamily;
    const row =
      catalogIntegrationFamily && !input.integrationFamilyId
        ? {
            ...input,
            integrationFamilyId: (
              await findOrCreateIntegrationFamily(input, catalogIntegrationFamily)
            ).id,
          }
        : input;

    const grantEntitlements = async (integration: Integration) => ({
      ...integration,
      targetEntitlements: await changeEntitlements(
        writer,
        { model: 'Integration', id: integration.id },
        { add: entitlements },
      ),
    });

    if (!isIntegrationOnePer(row.provider, 'owner'))
      return grantEntitlements(await db.integration.create({ data: row }));

    const ownerColumns = [
      'provider',
      'ownerModel',
      ...polymorphicKeyColumns('Integration', 'ownerModel', row.ownerModel),
    ];
    const existing = await fetchOnePerOwnerRowForUpdate<
      Pick<Integration, 'id' | 'provider' | 'deletedAt'>
    >('Integration', pick(row, ownerColumns));
    if (!existing) return grantEntitlements(await db.integration.create({ data: row }));

    const integration = await db.withDeleted(() =>
      db.integration.update({
        where: { id: existing.id },
        data: {
          ...omit(row, [...ownerColumns, 'integrationFamilyId']),
          ...(existing.deletedAt ? { deletedAt: null } : {}),
        },
      }),
    );
    return grantEntitlements(integration);
  });
