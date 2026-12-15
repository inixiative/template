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
import { validateArtifactCreateAtOwner } from '#/modules/artifact/validations/validateArtifactCreateAtOwner';
import { validateArtifactPermission } from '#/modules/artifact/validations/validateArtifactPermission';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';
import { fetchArtifactMinimumReadableVersionOrThrow } from '#/modules/fileVersion/services/fileVersionUtils';

type CopyArtifactInput =
  | { source: Artifact; targetContainerArtifactId: string; name?: string; includeHistory?: boolean }
  | { source: Artifact; owner: OwnerRef; name?: string; includeHistory?: boolean };

export const copyArtifactInto = async (
  source: Artifact,
  targetContainer: Artifact,
  options?: { name?: string; minimumReadableVersion?: number; includeHistory?: boolean },
): Promise<Artifact> => {
  const copy = await insertArtifact(
    { ...ownerColumns(targetContainer), kind: source.kind, name: options?.name ?? source.name },
    targetContainer,
  );
  if (source.kind === ArtifactKind.file) {
    const minimumReadableVersion = options?.minimumReadableVersion ?? 1;
    if (options?.includeHistory) {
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
    } else {
      const latest = await db.fileVersion.findFirst({
        where: {
          artifactId: source.id,
          status: FileVersionStatus.active,
          version: { gte: minimumReadableVersion },
        },
        orderBy: { version: 'desc' },
      });
      if (latest) {
        await db.fileVersion.create({
          data: {
            artifactId: copy.id,
            key: latest.key,
            contentType: latest.contentType,
            size: latest.size,
            sha256: latest.sha256,
            status: FileVersionStatus.active,
            revertedFrom: null,
            description: latest.description,
          },
        });
      }
    }
  }
  return copy;
};

export const copyArtifact = async (permix: Permix, input: CopyArtifactInput): Promise<Artifact> => {
  const { source, name, includeHistory = false } = input;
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
    return copyArtifactInto(lockedSource, lockedTarget, {
      name,
      minimumReadableVersion,
      includeHistory,
    });
  });
};
