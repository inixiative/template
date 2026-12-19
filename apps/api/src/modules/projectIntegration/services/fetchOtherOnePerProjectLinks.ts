/**
 * @atlas
 * @kind query
 * @partOf feature:project
 * @uses infrastructure:prisma, infrastructure:redis
 */
import { db } from '@template/db';
import type { Integration } from '@template/db/generated/client/client';
import { isIntegrationOnePer } from '@template/shared/integrations/integrationOnePer';

export const fetchOtherOnePerProjectLinks = async (
  projectIds: readonly string[],
  integration: Pick<Integration, 'id' | 'provider'>,
): Promise<Array<{ projectId: string; integrationId: string }>> => {
  if (!isIntegrationOnePer(integration.provider, 'project') || projectIds.length === 0) return [];
  await db.findForUpdate(
    'ProjectIntegration',
    { projectId: { in: [...projectIds] } },
    { upserting: true },
  );
  return db.projectIntegration.findMany({
    where: {
      projectId: { in: [...projectIds] },
      integrationId: { not: integration.id },
      integration: { provider: integration.provider },
    },
    select: { projectId: true, integrationId: true },
  });
};
