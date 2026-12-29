/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, mutex, primitive:authz
 */
import { db, type HydratedRecord, hydrateMany } from '@template/db';
import type { Artifact, Prisma } from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { artifactMinimumReadableVersion } from '@template/permissions/rebac/artifactAccess';
import { ARTIFACT_MAX_DEPTH, isContainerKind } from '@template/shared/artifact';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import {
  artifactPseudoRecord,
  fetchOwnerRootArtifact,
  type OwnerRef,
  ownerColumns,
  withLockedArtifacts,
} from '#/modules/artifact/services/artifactOwner';
import { fetchArtifact, insertArtifact } from '#/modules/artifact/services/artifactPlacementUtils';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';
import { fetchArtifactMinimumReadableVersion } from '#/modules/fileVersion/services/fileVersionUtils';

type CopyArtifactInput =
  | { source: Artifact; targetContainerArtifactId: string; name?: string; includeHistory?: boolean }
  | { source: Artifact; owner: OwnerRef; name?: string; includeHistory?: boolean };

export type CopyArtifactIntoOptions = {
  name?: string;
  minimumReadableVersion?: number;
  maxVersion?: number;
  confirmedAtLte?: Date;
  includeHistory?: boolean;
  recursive?: {
    permix: Permix;
    bridgeData?: Record<string, Record<string, unknown>[]>;
    hydratedById?: Map<string, HydratedRecord>;
    depth?: number;
    visitedIds?: Set<string>;
  };
};

const readableFileVersionWhere = (
  artifactId: string,
  options?: CopyArtifactIntoOptions,
): Prisma.FileVersionWhereInput => {
  const minimumReadableVersion = options?.minimumReadableVersion ?? 1;
  return {
    artifactId,
    status: FileVersionStatus.active,
    version: {
      gte: minimumReadableVersion,
      ...(options?.maxVersion !== undefined ? { lte: options.maxVersion } : {}),
    },
    ...(options?.confirmedAtLte
      ? {
          OR: [
            { confirmedAt: { lte: options.confirmedAtLte } },
            { confirmedAt: null, createdAt: { lte: options.confirmedAtLte } },
          ],
        }
      : {}),
  };
};

export const copyArtifactInto = async (
  source: Artifact,
  targetContainer: Artifact,
  options?: CopyArtifactIntoOptions,
): Promise<Artifact> => {
  const copy = await insertArtifact(
    { ...ownerColumns(targetContainer), kind: source.kind, name: options?.name ?? source.name },
    targetContainer,
  );
  if (source.kind === ArtifactKind.file) {
    const minimumReadableVersion = options?.minimumReadableVersion ?? 1;
    const where = readableFileVersionWhere(source.id, options);
    const now = new Date();
    if (options?.includeHistory) {
      const versions = await db.fileVersion.findMany({ where, orderBy: { version: 'asc' } });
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
            confirmedAt: v.confirmedAt ?? now,
            revertedFrom:
              v.revertedFrom !== null && v.revertedFrom >= minimumReadableVersion
                ? v.revertedFrom
                : null,
            description: v.description,
          })),
        });
      }
    } else {
      const latest = await db.fileVersion.findFirst({ where, orderBy: { version: 'desc' } });
      if (latest) {
        await db.fileVersion.create({
          data: {
            artifactId: copy.id,
            key: latest.key,
            contentType: latest.contentType,
            size: latest.size,
            sha256: latest.sha256,
            status: FileVersionStatus.active,
            confirmedAt: latest.confirmedAt ?? now,
            revertedFrom: null,
            description: latest.description,
          },
        });
      }
    }
  } else if (isContainerKind(source.kind) && options?.recursive) {
    const {
      permix,
      bridgeData,
      hydratedById,
      depth = 0,
      visitedIds = new Set<string>(),
    } = options.recursive;
    if (depth < ARTIFACT_MAX_DEPTH && !visitedIds.has(source.id)) {
      const nextVisited = new Set(visitedIds);
      nextVisited.add(source.id);
      const placements = await db.artifactPlacement.findMany({
        where: { containerArtifactId: source.id },
        include: { artifact: true },
        orderBy: { createdAt: 'asc' },
      });
      const children = placements
        .map((placement) => placement.artifact)
        .filter((child) => child.deletedAt === null && !nextVisited.has(child.id));
      if (children.length > 0) {
        const missing = children.filter((child) => !hydratedById?.has(child.id));
        const newlyHydrated = missing.length > 0 ? await hydrateMany('artifact', missing) : [];
        const hydratedMissingById = new Map<string, HydratedRecord>();
        for (let i = 0; i < missing.length; i++) {
          const record = newlyHydrated[i];
          if (record) hydratedMissingById.set(missing[i]!.id, record);
        }
        for (const child of children) {
          const hydratedChild = hydratedById?.get(child.id) ?? hydratedMissingById.get(child.id);
          if (!hydratedChild) continue;
          const childFloor = artifactMinimumReadableVersion(permix, hydratedChild, bridgeData);
          if (childFloor === null) continue;
          if (child.kind === ArtifactKind.file) {
            const hasEligibleVersion = await db.fileVersion.findFirst({
              where: readableFileVersionWhere(child.id, {
                minimumReadableVersion: childFloor,
                confirmedAtLte: options.confirmedAtLte,
              }),
              select: { id: true },
            });
            if (!hasEligibleVersion) continue;
          }
          await copyArtifactInto(child, copy, {
            minimumReadableVersion: childFloor,
            confirmedAtLte: options.confirmedAtLte,
            includeHistory: options.includeHistory,
            recursive: {
              permix,
              bridgeData,
              hydratedById,
              depth: depth + 1,
              visitedIds: nextVisited,
            },
          });
        }
      }
    }
  }
  return copy;
};

export const copyArtifact = async (permix: Permix, input: CopyArtifactInput): Promise<Artifact> => {
  const { source, name, includeHistory } = input;
  validateNotRootArtifact(source, 'Root container cannot be copied');

  let targetContainer: Artifact;
  if ('owner' in input) {
    await validateRecordPermission(
      permix,
      'artifact',
      artifactPseudoRecord(source.kind, input.owner),
      'create',
    );
    targetContainer = await fetchOwnerRootArtifact(input.owner);
  } else {
    targetContainer = await fetchArtifact(input.targetContainerArtifactId);
    await validateRecordPermission(
      permix,
      'artifact',
      artifactPseudoRecord(source.kind, targetContainer),
      'create',
    );
  }
  await validateRecordPermission(permix, 'artifact', targetContainer, 'operate');

  return withLockedArtifacts([source, targetContainer], async (locked) => {
    const lockedSource = locked.get(source.id)!;
    const lockedTarget = locked.get(targetContainer.id)!;
    await validateRecordPermission(permix, 'artifact', lockedSource, 'read');
    await validateRecordPermission(permix, 'artifact', lockedTarget, 'operate');
    await validateRecordPermission(
      permix,
      'artifact',
      artifactPseudoRecord(lockedSource.kind, lockedTarget),
      'create',
    );
    const minimumReadableVersion =
      lockedSource.kind === ArtifactKind.file
        ? await fetchArtifactMinimumReadableVersion(permix, lockedSource)
        : 1;
    return copyArtifactInto(lockedSource, lockedTarget, {
      name,
      minimumReadableVersion,
      includeHistory,
    });
  });
};
