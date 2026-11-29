/**
 * @atlas
 * @kind service
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { db } from '@template/db';
import type { Integration } from '@template/db/generated/client/client';
import { IntegrationResourceStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { keyBy, uniq } from 'lodash-es';
import { makeError } from '#/lib/errors';
import type { IntegrationCreateProjectIntegrationInput } from '#/modules/integration/schemas/integrationProjectIntegrationSchemas';
import { validateIntegrationProjectIntegrations } from '#/modules/integration/validations/validateIntegrationProjectIntegrations';
import { upsertProjectIntegration } from '#/modules/projectIntegration/services/upsertProjectIntegration';

export const createManyIntegrationProjectIntegrations = async (
  permix: Permix,
  integrationId: string,
  entries: readonly IntegrationCreateProjectIntegrationInput[],
) => {
  validateIntegrationProjectIntegrations(entries);

  return await db.txn(async () => {
    const existingProjectIds = uniq(
      entries.map((entry) => entry.projectId).filter((id): id is string => typeof id === 'string'),
    ).sort();
    for (const existingProjectId of existingProjectIds) {
      await db.findForUpdate('Project', { id: existingProjectId });
    }

    const [integration] = await db.findForUpdate<Integration>('Integration', { id: integrationId });
    if (!integration) {
      throw makeError({ status: 404, message: `Integration ${integrationId} not found` });
    }

    const projectIntegrationIds: string[] = [];
    for (const entry of entries) {
      const projectIntegration = await upsertProjectIntegration(permix, integration, entry);
      projectIntegrationIds.push(projectIntegration.id);
    }

    const rows = await db.projectIntegration.findMany({
      where: { id: { in: projectIntegrationIds } },
      include: {
        project: true,
        projectIntegrationResources: {
          where: {
            integrationResource: { status: { not: IntegrationResourceStatus.untracked } },
          },
        },
      },
    });
    const rowsById = keyBy(rows, 'id');
    return projectIntegrationIds.map((id) => rowsById[id]!);
  });
};
