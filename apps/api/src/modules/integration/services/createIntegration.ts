/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses primitive:authz, infrastructure:prisma, infrastructure:redis
 */
import { db, type EntitlementInput, type Prisma, polymorphicKeyColumns } from '@template/db';
import type { Integration } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions';
import { isIntegrationOnePer } from '@template/shared/integrations/integrationOnePer';
import { projectIntegrationOwnerViolation } from '@template/shared/integrations/projectIntegrationOwner';
import { omit, orderBy, pick } from 'es-toolkit';
import { changeEntitlements } from '#/lib/permissions/changeEntitlements';
import { includeIntegrationResponse } from '#/modules/integration/queries/integrationIncludes';
import { validateIntegrationConfiguration } from '#/modules/integration/validations/validateIntegrationConfiguration';
import { validateIntegrationRole } from '#/modules/integration/validations/validateIntegrationRole';
import { findOrCreateIntegrationFamilyIdToJoin } from '#/modules/integrationFamily/services/findOrCreateIntegrationFamilyIdToJoin';
import { validateKeptIntegrationFamily } from '#/modules/integrationFamily/validations/validateKeptIntegrationFamily';
import { fetchOtherOnePerProjectLinks } from '#/modules/projectIntegration/services/fetchOtherOnePerProjectLinks';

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

    const grantEntitlements = async ({ id }: Integration) => {
      await changeEntitlements(writer, { model: 'Integration', id }, { add: entitlements });
      return db.integration.findUniqueOrThrow({
        where: { id },
        include: includeIntegrationResponse,
      });
    };

    const createJoiningItsFamily = async () =>
      grantEntitlements(
        await db.integration.create({
          data: {
            ...input,
            integrationFamilyId: await findOrCreateIntegrationFamilyIdToJoin(input),
          },
        }),
      );

    if (!isIntegrationOnePer(input.provider, 'owner')) return createJoiningItsFamily();

    const ownerColumns = [
      'provider',
      'ownerModel',
      ...polymorphicKeyColumns('Integration', 'ownerModel', input.ownerModel),
    ];
    const ownersRows = await db.withDeleted(() =>
      db.findForUpdate<
        Pick<
          Integration,
          | 'id'
          | 'provider'
          | 'organizationId'
          | 'spaceId'
          | 'userId'
          | 'deletedAt'
          | 'integrationFamilyId'
        >
      >('Integration', pick(input as Record<string, unknown>, ownerColumns), { upserting: true }),
    );
    const [existing] = orderBy(
      ownersRows,
      [(found) => found.deletedAt !== null, (item) => item.deletedAt],
      ['asc', 'desc'],
    );
    if (!existing) return createJoiningItsFamily();
    await validateKeptIntegrationFamily(existing, input);

    const revivedLinks = existing.deletedAt
      ? await db.withDeleted(() =>
          db.projectIntegration.findMany({
            where: { integrationId: existing.id, deletedAt: existing.deletedAt },
            select: {
              id: true,
              projectId: true,
              project: { select: { organizationId: true, spaceId: true, userId: true } },
            },
          }),
        )
      : [];
    const takenProjectIds = new Set(
      (
        await fetchOtherOnePerProjectLinks(
          revivedLinks.map((link) => link.projectId),
          existing,
        )
      ).map((link) => link.projectId),
    );
    const linksToKeepDeleted = revivedLinks
      .filter(
        (link) =>
          takenProjectIds.has(link.projectId) ||
          projectIntegrationOwnerViolation(link.project, existing) !== null,
      )
      .map((link) => link.id);

    const integration = await db.withDeleted(() =>
      db.integration.update({
        where: { id: existing.id },
        data: {
          ...omit(input as Record<string, unknown>, [...ownerColumns, 'integrationFamilyId']),
          ...(existing.deletedAt ? { deletedAt: null } : {}),
        },
      }),
    );
    if (linksToKeepDeleted.length)
      await db.projectIntegration.updateManyAndReturn({
        where: { id: { in: linksToKeepDeleted } },
        data: { deletedAt: new Date() },
      });
    return grantEntitlements(integration);
  });
