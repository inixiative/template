/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Prisma } from '@template/db/generated/client/client';
import { ArtifactKind } from '@template/db/generated/client/enums';
import { uniq } from 'es-toolkit';
import {
  ARTIFACT_OWNER_SELECT,
  artifactOwner,
  fetchOwnerRootArtifact,
  type OwnedArtifact,
  ownerColumns,
  sameArtifactOwner,
} from '#/modules/artifact/services/artifactOwner';

type OrphanedArtifact = OwnedArtifact & { id: string };

export const fetchOrphanedArtifacts = async (
  where: Prisma.ArtifactWhereInput,
  excludingContainerArtifactId?: string,
): Promise<OrphanedArtifact[]> =>
  db.withoutDeleted(async () => {
    const candidates = await db.artifact.findMany({
      where: { ...where, kind: { not: ArtifactKind.root } },
      select: {
        id: true,
        ...ARTIFACT_OWNER_SELECT,
        artifactPlacementsAsArtifact: {
          ...(excludingContainerArtifactId
            ? { where: { containerArtifactId: { not: excludingContainerArtifactId } } }
            : {}),
          select: {
            containerArtifact: { select: ARTIFACT_OWNER_SELECT },
          },
        },
      },
    });

    return candidates.filter(
      (artifact) =>
        !artifact.artifactPlacementsAsArtifact.some((placement) =>
          sameArtifactOwner(placement.containerArtifact, artifact),
        ),
    );
  });

export const reparentOrphanedArtifacts = async (artifactIds: string[]): Promise<Set<string>> => {
  const uniqueIds = uniq(artifactIds);
  const reparentedIds = new Set<string>();
  if (uniqueIds.length === 0) return reparentedIds;

  await db.withoutDeleted(async () => {
    const orphans = await fetchOrphanedArtifacts({ id: { in: uniqueIds } });
    const byOwner = new Map<string, { ownerFields: OwnedArtifact; orphanIds: string[] }>();
    for (const artifact of orphans) {
      const { ownerModel, ownerId } = artifactOwner(artifact);
      const key = `${ownerModel}:${ownerId}`;
      const group = byOwner.get(key) ?? { ownerFields: ownerColumns(artifact), orphanIds: [] };
      group.orphanIds.push(artifact.id);
      byOwner.set(key, group);
    }

    const sortedGroups = [...byOwner.entries()].sort(([a], [b]) => a.localeCompare(b));
    for (const [, { ownerFields, orphanIds }] of sortedGroups) {
      const root = await fetchOwnerRootArtifact(ownerFields);
      const created = await db.artifactPlacement.createManyAndReturn({
        data: orphanIds.map((id) => ({
          containerArtifactId: root.id,
          artifactId: id,
          readAccess: 'private' as const,
          operateAccess: 'private' as const,
        })),
        skipDuplicates: true,
      });
      for (const row of created) reparentedIds.add(row.artifactId);
    }
  });
  return reparentedIds;
};
