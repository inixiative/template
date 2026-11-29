/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { db } from '@template/db';
import type { Integration, ProjectIntegration } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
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

    // why: process non-identity updates first so swapping identity within one request never trips the partial unique index
    const orderedResourceInputs = [...resourceInputs].sort(
      (a, b) => Number(Boolean(a.isIdentity)) - Number(Boolean(b.isIdentity)),
    );

    for (const resourceInput of orderedResourceInputs) {
      const resource = await db.integrationResource.findFirst({
        where: { id: resourceInput.integrationResourceId, integrationId: integration.id },
      });
      if (!resource) {
        throw makeError({
          status: 404,
          message: `IntegrationResource ${resourceInput.integrationResourceId} not found`,
        });
      }

      const resourcePair = {
        projectId: projectIntegration.projectId,
        integrationResourceId: resource.id,
      };
      const candidateIsIdentity = resourceInput.isIdentity ?? false;
      if (
        !(await holdsOnRecord(
          permix,
          'projectIntegrationResource',
          {
            id: '',
            ...resourcePair,
            projectIntegrationId: projectIntegration.id,
            isIdentity: candidateIsIdentity,
          },
          'create',
        ))
      ) {
        throw makeError({ status: 403, message: 'Access denied' });
      }

      const conflictingIdentity =
        resourceInput.isIdentity !== false
          ? await db.projectIntegrationResource.findFirst({
              where: {
                projectIntegrationId: projectIntegration.id,
                isIdentity: true,
                integrationResourceId: { not: resource.id },
              },
            })
          : null;
      if (resourceInput.isIdentity === true && conflictingIdentity) {
        throw makeError({
          status: 409,
          message: 'Project already has an identity resource for this Integration',
        });
      }

      const updateIsIdentity: { isIdentity?: boolean } = {};
      if (resourceInput.isIdentity !== undefined) {
        updateIsIdentity.isIdentity = resourceInput.isIdentity;
      } else if (conflictingIdentity) {
        updateIsIdentity.isIdentity = false;
      }

      await db.withDeleted(() =>
        db.projectIntegrationResource.upsert({
          where: { projectId_integrationResourceId: resourcePair },
          create: {
            ...resourcePair,
            projectIntegrationId: projectIntegration.id,
            isIdentity: candidateIsIdentity,
          },
          update: {
            deletedAt: null,
            projectIntegrationId: projectIntegration.id,
            ...updateIsIdentity,
          },
        }),
      );
    }
  });
};
