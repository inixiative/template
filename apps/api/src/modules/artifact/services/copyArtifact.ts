/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, mutex, primitive:authz
 */
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import {
  fetchOwnerRootArtifactOrThrow,
  type OwnerRef,
  ownerColumns,
  withLockedArtifacts,
} from '#/modules/artifact/services/artifactOwner';
import {
  fetchArtifactOrThrow,
  insertArtifact,
} from '#/modules/artifact/services/artifactPlacementUtils';
import { fetchArtifactMinimumReadableVersionOrThrow } from '#/modules/artifact/services/fileVersionUtils';
import { validateArtifactCreateAtOwner } from '#/modules/artifact/validations/validateArtifactCreateAtOwner';
import { validateArtifactPermission } from '#/modules/artifact/validations/validateArtifactPermission';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';

type CopyArtifactInput =
  | { source: Artifact; targetContainerArtifactId: string; name?: string }
  | { source: Artifact; owner: OwnerRef; name?: string };

export const copyArtifactInto = async (
  source: Artifact,
  targetContainer: Artifact,
  options?: { name?: string; minimumReadableVersion?: number },
): Promise<Artifact> => {
  const copy = await insertArtifact(
    { ...ownerColumns(targetContainer), kind: source.kind, name: options?.name ?? source.name },
    targetContainer,
  );
  if (source.kind === ArtifactKind.file) {
    const minimumReadableVersion = options?.minimumReadableVersion ?? 1;
    const versions = await db.fileVersion.findMany({
      where: {
        artifactId: source.id,
        status: FileVersionStatus.active,
        version: { gte: minimumReadableVersion },
      },
      orderBy: { version: 'asc' },
    });
    if (versions.length > 0) {
      await db.fileVersion.createManyAndReturn({
        data: versions.map((v) => ({
          artifactId: copy.id,
          version: v.version,
          key: v.key,
          contentType: v.contentType,
          size: v.size,
          sha256: v.sha256,
          status: FileVersionStatus.active,
          revertedFrom:
            v.revertedFrom !== null && v.revertedFrom >= minimumReadableVersion
              ? v.revertedFrom
              : null,
          description: v.description,
        })),
      });
    }
  }
  return copy;
};

export const copyArtifact = async (permix: Permix, input: CopyArtifactInput): Promise<Artifact> => {
  const { source, name } = input;
  validateNotRootArtifact(source, 'Root container cannot be copied');

  let targetContainer: Artifact;
  if ('owner' in input) {
    await validateArtifactCreateAtOwner(permix, source.kind, input.owner);
    targetContainer = await fetchOwnerRootArtifactOrThrow(input.owner);
  } else {
    targetContainer = await fetchArtifactOrThrow(input.targetContainerArtifactId);
    await validateArtifactCreateAtOwner(permix, source.kind, targetContainer);
  }
  await validateArtifactPermission(permix, targetContainer, 'operate');

  return withLockedArtifacts([source, targetContainer], async (locked) => {
    const lockedSource = locked.get(source.id)!;
    const lockedTarget = locked.get(targetContainer.id)!;
    await validateArtifactPermission(permix, lockedSource, 'read');
    await validateArtifactPermission(permix, lockedTarget, 'operate');
    await validateArtifactCreateAtOwner(permix, lockedSource.kind, lockedTarget);
    const minimumReadableVersion =
      lockedSource.kind === ArtifactKind.file
        ? await fetchArtifactMinimumReadableVersionOrThrow(permix, lockedSource)
        : 1;
    return copyArtifactInto(lockedSource, lockedTarget, { name, minimumReadableVersion });
  });
};
