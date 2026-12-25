/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories
 */
import { buildProject } from '@template/db/test';
import type { ProjectRecord } from '@template/ui/lib/projectContextQueries';
import { noOwnerIds, type RecordOwner } from '@template/ui/test/recordOwner';

export const buildProjectRecord = async (
  name: string,
  owner: RecordOwner,
): Promise<ProjectRecord> => {
  const { entity } = await buildProject({
    name,
    description: null,
    readAccess: 'private',
    operateAccess: 'private',
    ...noOwnerIds,
    ...owner,
  });
  return entity.__serialize();
};
