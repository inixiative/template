/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { db, type Prisma } from '@template/db';
import type { Integration, ProjectIntegration } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions/client';
import { indexBy } from '@template/shared/utils/indexBy';
import { makeError } from '#/lib/errors';
import { validatePseudoRecordPermission } from '#/lib/permissions/validatePseudoRecordsPermission';
import type { ProjectIntegrationResourceUpsertInput } from '#/modules/integration/schemas/integrationProjectIntegrationSchemas';

export type UpsertProjectIntegrationResourcesOptions = {
  clearRevivedIdentity?: boolean;
};

export const upsertProjectIntegrationResources = async (
  permix: Permix,
  integration: Integration,
  projectIntegration: ProjectIntegration,
  resourceInputs: readonly ProjectIntegrationResourceUpsertInput[],
  options?: UpsertProjectIntegrationResourcesOptions,
): Promise<void> => {
  if (resourceInputs.length === 0) return;

  await db.txn(async () => {
    if (
      options?.clearRevivedIdentity &&
      resourceInputs.some((resourceInput) => resourceInput.isIdentity === true)
    ) {
      // why: reviving a tombstoned ProjectIntegration also revives prior cascaded identity rows; clear stale identity before applying the request's identity.
      await db.projectIntegrationResource.updateManyAndReturn({
        where: { projectIntegrationId: projectIntegration.id, isIdentity: true },
        data: { isIdentity: false },
      });
    }

    // why: evaluate explicit isIdentity: true last so swapping identity in one request clears the old holder before the conflict check
    const orderedResourceInputs = [...resourceInputs].sort(
      (a, b) => Number(Boolean(a.isIdentity)) - Number(Boolean(b.isIdentity)),
    );
    const resourceIds = orderedResourceInputs.map(
      (resourceInput) => resourceInput.integrationResourceId,
    );

    const resources = await db.integrationResource.findMany({
      where: { id: { in: resourceIds }, integrationId: integration.id },
      select: { id: true },
    });
    const existingRows = await db.withDeleted(() =>
      db.projectIntegrationResource.findMany({
        where: {
          projectId: projectIntegration.projectId,
          integrationResourceId: { in: resourceIds },
        },
        select: { id: true, integrationResourceId: true, isIdentity: true },
      }),
    );
    const liveIdentity = await db.projectIntegrationResource.findFirst({
      where: { projectIntegrationId: projectIntegration.id, isIdentity: true },
      select: { integrationResourceId: true },
    });

    const foundResourceIds = new Set(resources.map((resource) => resource.id));
    const existingByResourceId = indexBy(existingRows, (row) => row.integrationResourceId);
    let liveIdentityResourceId: string | null = liveIdentity?.integrationResourceId ?? null;

    const updateToNonIdentityIds: string[] = [];
    let updateToIdentityId: string | null = null;
    const toCreate: Prisma.ProjectIntegrationResourceCreateManyInput[] = [];

    for (const resourceInput of orderedResourceInputs) {
      const resourceId = resourceInput.integrationResourceId;
      if (!foundResourceIds.has(resourceId)) {
        throw makeError({
          status: 404,
          message: `IntegrationResource ${resourceId} not found`,
        });
      }

      const candidateIsIdentity = resourceInput.isIdentity ?? false;
      await validatePseudoRecordPermission(
        permix,
        'projectIntegrationResource',
        {
          projectId: projectIntegration.projectId,
          integrationResourceId: resourceId,
          projectIntegrationId: projectIntegration.id,
          isIdentity: candidateIsIdentity,
        },
        'create',
      );

      const hasConflictingIdentity =
        resourceInput.isIdentity !== false &&
        liveIdentityResourceId !== null &&
        liveIdentityResourceId !== resourceId;

      if (resourceInput.isIdentity === true && hasConflictingIdentity) {
        throw makeError({
          status: 409,
          message: 'Project already has an identity resource for this Integration',
        });
      }

      const existing = existingByResourceId.get(resourceId);
      if (existing) {
        const inheritedIsIdentity = hasConflictingIdentity ? false : existing.isIdentity;
        const nextIsIdentity = resourceInput.isIdentity ?? inheritedIsIdentity;

        if (nextIsIdentity) {
          liveIdentityResourceId = resourceId;
          updateToIdentityId = existing.id;
        } else {
          if (liveIdentityResourceId === resourceId) liveIdentityResourceId = null;
          updateToNonIdentityIds.push(existing.id);
        }
      } else {
        if (candidateIsIdentity) liveIdentityResourceId = resourceId;
        toCreate.push({
          projectId: projectIntegration.projectId,
          integrationResourceId: resourceId,
          projectIntegrationId: projectIntegration.id,
          isIdentity: candidateIsIdentity,
        });
      }
    }

    // why: demotions must land before promotions or creates so swapping identity never trips the partial unique index
    if (updateToNonIdentityIds.length > 0) {
      await db.withDeleted(() =>
        db.projectIntegrationResource.updateManyAndReturn({
          where: { id: { in: updateToNonIdentityIds } },
          data: {
            deletedAt: null,
            projectIntegrationId: projectIntegration.id,
            isIdentity: false,
          },
        }),
      );
    }

    if (updateToIdentityId !== null) {
      await db.withDeleted(() =>
        db.projectIntegrationResource.update({
          where: { id: updateToIdentityId },
          data: {
            deletedAt: null,
            projectIntegrationId: projectIntegration.id,
            isIdentity: true,
          },
        }),
      );
    }

    if (toCreate.length > 0) {
      await db.projectIntegrationResource.createManyAndReturn({
        data: toCreate,
      });
    }
  });
};
