/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { db, TENANT_COLUMNS } from '@template/db';
import type { Integration, ProjectIntegration } from '@template/db/generated/client/client';
import type { ProjectOwnerModel } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { pick } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import type { IntegrationCreateProjectIntegrationInput } from '#/modules/integration/schemas/integrationProjectIntegrationSchemas';
import { createProject } from '#/modules/project/services/createProject';
import { validateNoOtherOnePerProjectLink } from '#/modules/projectIntegration/validations/validateNoOtherOnePerProjectLink';
import { upsertProjectIntegrationResources } from '#/modules/projectIntegrationResource/services/upsertProjectIntegrationResources';

const resolveProjectIdForIntegration = async (
  permix: Permix,
  integration: Integration,
  input: IntegrationCreateProjectIntegrationInput,
): Promise<string> => {
  if (input.projectId) {
    // Check permission before existence so unreadable/foreign UUIDs return 403 uniformly.
    const candidate = { id: '', projectId: input.projectId, integrationId: integration.id };
    if (!(await holdsOnRecord(permix, 'projectIntegration', candidate, 'create'))) {
      throw makeError({ status: 403, message: 'Access denied' });
    }
    const existing = await db.project.findFirst({ where: { id: input.projectId } });
    if (!existing)
      throw makeError({ status: 404, message: `Project ${input.projectId} not found` });
    return existing.id;
  }

  if (!input.project) {
    throw makeError({ status: 422, message: 'ProjectIntegration requires projectId or project' });
  }

  const created = await createProject(
    permix,
    {
      ownerModel: integration.ownerModel as ProjectOwnerModel,
      ...pick(integration, TENANT_COLUMNS),
    },
    input.project,
  );
  const candidate = { id: '', projectId: created.id, integrationId: integration.id };
  if (!(await holdsOnRecord(permix, 'projectIntegration', candidate, 'create'))) {
    throw makeError({ status: 403, message: 'Access denied' });
  }
  return created.id;
};

export const upsertProjectIntegration = async (
  permix: Permix,
  integration: Integration,
  input: IntegrationCreateProjectIntegrationInput,
): Promise<ProjectIntegration> =>
  db.txn(async () => {
    const projectId = await resolveProjectIdForIntegration(permix, integration, input);
    const pair = { projectId, integrationId: integration.id };

    await validateNoOtherOnePerProjectLink(projectId, integration);

    const [prior] = await db.withDeleted(() =>
      db.findForUpdate<ProjectIntegration>('ProjectIntegration', pair, { upserting: true }),
    );
    const revivingDeletedLink = Boolean(prior?.deletedAt);

    const projectIntegration = await db.withDeleted(() =>
      db.projectIntegration.upsert({
        where: { projectId_integrationId: pair },
        create: pair,
        update: { deletedAt: null },
      }),
    );

    if (input.projectIntegrationResources?.length) {
      await upsertProjectIntegrationResources(
        permix,
        integration,
        projectIntegration,
        input.projectIntegrationResources,
        { clearRevivedIdentity: revivingDeletedLink },
      );
    }

    return projectIntegration;
  });
