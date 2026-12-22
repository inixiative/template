/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind } from '@template/db/generated/client/enums';
import { fetchOrphanedArtifacts } from '#/hooks/artifactTree/reparentOrphanedArtifacts';

export const fetchReparentedArtifactCount = async (
  artifact: Pick<Artifact, 'id' | 'kind'>,
): Promise<number> => {
  if (artifact.kind === ArtifactKind.file) return 0;
  const orphans = await fetchOrphanedArtifacts(
    { artifactPlacementsAsArtifact: { some: { containerArtifactId: artifact.id } } },
    artifact.id,
  );
  return orphans.length;
};
