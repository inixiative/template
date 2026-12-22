/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind } from '@template/db/generated/client/enums';
import { sameArtifactOwner } from '#/modules/artifact/services/artifactOwner';

/**
 * Counts surviving child artifacts inside `artifact` that `reparentOrphanedArtifacts` would move
 * to their owner's root as private when `artifact` is deleted (no remaining same-owner container).
 */
export const fetchReparentedArtifactCount = async (
  artifact: Pick<Artifact, 'id' | 'kind'>,
): Promise<number> => {
  if (artifact.kind === ArtifactKind.file) return 0;

  return db.withoutDeleted(async () => {
    const placements = await db.artifactPlacement.findMany({
      where: { containerArtifactId: artifact.id },
      select: {
        artifact: {
          select: {
            id: true,
            kind: true,
            deletedAt: true,
            ownerModel: true,
            userId: true,
            organizationId: true,
            spaceId: true,
            artifactPlacementsAsArtifact: {
              select: {
                containerArtifactId: true,
                containerArtifact: {
                  select: {
                    ownerModel: true,
                    userId: true,
                    organizationId: true,
                    spaceId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    let count = 0;
    for (const { artifact: child } of placements) {
      if (child.deletedAt != null || child.kind === ArtifactKind.root) continue;
      const keepsSameOwnerPlacement = child.artifactPlacementsAsArtifact.some(
        (placement) =>
          placement.containerArtifactId !== artifact.id &&
          sameArtifactOwner(placement.containerArtifact, child),
      );
      if (!keepsSameOwnerPlacement) count++;
    }
    return count;
  });
};
