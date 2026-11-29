/**
 * @atlas
 * @kind service
 * @partOf feature:project
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Integration, ProjectIntegration } from '@template/db/generated/client/client';
import { sortBy, uniq } from 'lodash-es';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { fetchOtherOnePerProjectLink } from '#/modules/projectIntegration/services/fetchOtherOnePerProjectLink';

type RevivedLink = Pick<ProjectIntegration, 'id' | 'projectId' | 'integrationId'>;

export const tombstoneRevivedLinksOnTakenProjects = async (links: readonly RevivedLink[]) => {
  const integrationsById = await fetchRowsById<Pick<Integration, 'id' | 'provider'>>(
    'Integration',
    uniq(links.map((link) => link.integrationId)),
    { id: true, provider: true },
  );
  for (const link of sortBy(links, 'id')) {
    const integration = integrationsById[link.integrationId];
    if (!integration || !(await fetchOtherOnePerProjectLink(link.projectId, integration))) continue;
    await db.projectIntegration.update({ where: { id: link.id }, data: { deletedAt: new Date() } });
  }
};
