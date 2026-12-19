/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories
 */
import { buildProject } from '@template/db/test';
import type { ProjectRecord } from '@template/ui/lib/projectContextQueries';

type Owner = Pick<ProjectRecord, 'ownerModel'> &
  Partial<Pick<ProjectRecord, 'organizationId' | 'spaceId' | 'userId'>>;
export const buildProjectRecord = async (name: string, owner: Owner): Promise<ProjectRecord> => {
  const { entity } = await buildProject({
    name,
    description: null,
    readAccess:
      owner.ownerModel === 'Space' || owner.ownerModel === 'Organization' ? 'tenant' : 'private',
    operateAccess: 'private',
    userId: null,
    organizationId: null,
    spaceId: null,
    ...owner,
  });
  return entity.__serialize();
};
