/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { Artifact } from '@template/db/generated/client/client';
import { fetchOrphanedArtifacts } from '#/hooks/artifactTree/reparentOrphanedArtifacts';

export const fetchReparentedArtifactCount = async (
  artifact: Pick<Artifact, 'id'>,
): Promise<number> => {
  const orphans = await fetchOrphanedArtifacts(
    { artifactPlacementsAsArtifact: { some: { containerArtifactId: artifact.id } } },
    artifact.id,
  );
  return orphans.length;
};
