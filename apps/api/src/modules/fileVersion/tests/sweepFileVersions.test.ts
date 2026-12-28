import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { Organization, OrganizationUser, User } from '@template/db/generated/client/client';
import { FileVersionStatus, Role } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createArtifact,
  createFileVersion,
  createOrganization,
  createOrganizationUser,
  createResourceBinding,
  createUser,
} from '@template/db/test';
import {
  FILE_PENDING_GRACE_SECONDS,
  FILE_PRESIGN_EXPIRES_SECONDS,
  fileStorageKey,
  fileStorageKeyNamespace,
} from '@template/shared/artifact';
import { storage } from '#/lib/storage';
import { withFileVersionConfirmLock } from '#/modules/fileVersion/services/fileVersionUtils';
import { sweepFileVersions } from '#/modules/fileVersion/services/sweepFileVersions';

const putTestObject = (key: string, body = 'test-bytes') =>
  storage.putObject({
    bucket: 'user',
    key,
    body: Buffer.from(body),
    contentType: 'image/png',
  });

describe('FEAT-030 Pass 3: sweepFileVersions (single FileVersion.status sweeper)', () => {
  let owner: User;
  let org: Organization;
  let orgMember: OrganizationUser;
  const createdStorageKeys: string[] = [];

  const putTrackedObject = async (key: string, body = 'test-bytes') => {
    createdStorageKeys.push(key);
    await putTestObject(key, body);
  };

  beforeEach(async () => {
    createdStorageKeys.length = 0;
    owner = (await createUser()).entity;
    org = (await createOrganization()).entity;
    orgMember = (
      await createOrganizationUser({ role: Role.owner }, { user: owner, organization: org })
    ).entity;
    expect(orgMember.id).toBeTruthy();
  });

  afterEach(async () => {
    for (const key of createdStorageKeys) {
      await storage.deleteObject({ bucket: 'user', key }).catch(() => undefined);
    }
    await cleanupTouchedTables(db);
  });

  it('expires stale pending uploads (live and soft-deleted), deletes uploads/{id} bytes, and leaves fresh or locked pending rows untouched', async () => {
    const now = new Date();
    const pastGrace = new Date(
      now.getTime() - (FILE_PRESIGN_EXPIRES_SECONDS + FILE_PENDING_GRACE_SECONDS + 120) * 1000,
    );
    const recent = new Date(now.getTime() - 60_000);

    const { entity: file } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'uploads.png',
    });

    const staleId = Bun.randomUUIDv7();
    const staleKey = fileStorageKey(fileStorageKeyNamespace.upload, staleId);
    await putTrackedObject(staleKey);
    const { entity: stalePending } = await createFileVersion({
      id: staleId,
      artifactId: file.id,
      version: 1,
      key: staleKey,
      status: FileVersionStatus.pending,
      confirmedAt: null,
      createdAt: pastGrace,
    });

    const deletedStaleId = Bun.randomUUIDv7();
    const deletedStaleKey = fileStorageKey(fileStorageKeyNamespace.upload, deletedStaleId);
    await putTrackedObject(deletedStaleKey);
    const { entity: deletedStalePending } = await createFileVersion({
      id: deletedStaleId,
      artifactId: file.id,
      version: 2,
      key: deletedStaleKey,
      status: FileVersionStatus.pending,
      confirmedAt: null,
      createdAt: pastGrace,
      deletedAt: pastGrace,
    });

    const freshId = Bun.randomUUIDv7();
    const freshKey = fileStorageKey(fileStorageKeyNamespace.upload, freshId);
    await putTrackedObject(freshKey);
    const { entity: freshPending } = await createFileVersion({
      id: freshId,
      artifactId: file.id,
      version: 3,
      key: freshKey,
      status: FileVersionStatus.pending,
      confirmedAt: null,
      createdAt: recent,
    });

    const lockedId = Bun.randomUUIDv7();
    const lockedKey = fileStorageKey(fileStorageKeyNamespace.upload, lockedId);
    await putTrackedObject(lockedKey);
    const { entity: lockedPending } = await createFileVersion({
      id: lockedId,
      artifactId: file.id,
      version: 4,
      key: lockedKey,
      status: FileVersionStatus.pending,
      confirmedAt: null,
      createdAt: pastGrace,
    });

    // Hold confirm lock on lockedPending while sweeping so sweeper skips it cleanly
    const result = await withFileVersionConfirmLock(lockedPending.id, () =>
      sweepFileVersions({ now }),
    );
    expect(result).toEqual({
      expiredPending: 2,
      resumedKeys: 0,
      purgedKeys: 0,
      purgedVersions: 0,
    });

    const [afterStale, afterDeletedStale, afterFresh, afterLocked] = await db.withDeleted(() =>
      Promise.all([
        db.fileVersion.findUniqueOrThrow({ where: { id: stalePending.id } }),
        db.fileVersion.findUniqueOrThrow({ where: { id: deletedStalePending.id } }),
        db.fileVersion.findUniqueOrThrow({ where: { id: freshPending.id } }),
        db.fileVersion.findUniqueOrThrow({ where: { id: lockedPending.id } }),
      ]),
    );
    expect(afterStale.status).toBe(FileVersionStatus.failed);
    expect(afterDeletedStale.status).toBe(FileVersionStatus.failed);
    expect(afterFresh.status).toBe(FileVersionStatus.pending);
    expect(afterLocked.status).toBe(FileVersionStatus.pending);

    expect(await storage.headObject({ bucket: 'user', key: staleKey })).toBeNull();
    expect(await storage.headObject({ bucket: 'user', key: deletedStaleKey })).toBeNull();
    expect(await storage.headObject({ bucket: 'user', key: freshKey })).not.toBeNull();
    expect(await storage.headObject({ bucket: 'user', key: lockedKey })).not.toBeNull();

    // Once confirm lock releases, lockedPending expires on the next sweep
    expect(await sweepFileVersions({ now })).toEqual({
      expiredPending: 1,
      resumedKeys: 0,
      purgedKeys: 0,
      purgedVersions: 0,
    });
    expect(await storage.headObject({ bucket: 'user', key: lockedKey })).toBeNull();
  });

  it('purges tombstoned active keys past retention, keeps keys within retention, and is idempotent', async () => {
    const now = new Date();
    const expiredDeletedAt = new Date(now.getTime() - 31 * 86_400_000);
    const recentDeletedAt = new Date(now.getTime() - 5 * 86_400_000);

    const { entity: oldFile } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'old.png',
      deletedAt: expiredDeletedAt,
    });
    const oldKey = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
    await putTrackedObject(oldKey);
    const { entity: oldV1 } = await createFileVersion({
      artifactId: oldFile.id,
      version: 1,
      key: oldKey,
      status: FileVersionStatus.active,
      deletedAt: expiredDeletedAt,
    });

    const { entity: recentFile } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'recent.png',
      deletedAt: recentDeletedAt,
    });
    const recentKey = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
    await putTrackedObject(recentKey);
    const { entity: recentV1 } = await createFileVersion({
      artifactId: recentFile.id,
      version: 1,
      key: recentKey,
      status: FileVersionStatus.active,
      deletedAt: recentDeletedAt,
    });

    const first = await sweepFileVersions({ now, retentionDays: 30 });
    expect(first).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 1,
      purgedVersions: 1,
    });

    const [afterOld, afterRecent] = await db.withDeleted(() =>
      Promise.all([
        db.fileVersion.findUniqueOrThrow({ where: { id: oldV1.id } }),
        db.fileVersion.findUniqueOrThrow({ where: { id: recentV1.id } }),
      ]),
    );
    expect(afterOld.status).toBe(FileVersionStatus.purged);
    expect(afterRecent.status).toBe(FileVersionStatus.active);
    expect(await storage.headObject({ bucket: 'user', key: oldKey })).toBeNull();
    expect(await storage.headObject({ bucket: 'user', key: recentKey })).not.toBeNull();

    // Idempotent second run
    expect(await sweepFileVersions({ now, retentionDays: 30 })).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 0,
      purgedVersions: 0,
    });
  });

  it('refuses to purge a shared immutable key while any live or within-retention copy references it, then purges once all copies expire', async () => {
    const now = new Date();
    const expiredDeletedAt = new Date(now.getTime() - 40 * 86_400_000);
    const recentDeletedAt = new Date(now.getTime() - 10 * 86_400_000);
    const sharedKey = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
    await putTrackedObject(sharedKey);

    const { entity: sourceFile } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'orig.png',
      deletedAt: expiredDeletedAt,
    });
    const { entity: sourceV1 } = await createFileVersion({
      artifactId: sourceFile.id,
      version: 1,
      key: sharedKey,
      status: FileVersionStatus.active,
      deletedAt: expiredDeletedAt,
    });

    const { entity: copyFile } = await createArtifact({
      ownerModel: 'Organization',
      organizationId: org.id,
      kind: 'file',
      name: 'copy.png',
    });
    const { entity: copyV1 } = await createFileVersion({
      artifactId: copyFile.id,
      version: 1,
      key: sharedKey,
      status: FileVersionStatus.active,
    });

    // Copy is still live -> sharedKey MUST stay intact
    expect(await sweepFileVersions({ now, retentionDays: 30 })).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 0,
      purgedVersions: 0,
    });
    expect(await storage.headObject({ bucket: 'user', key: sharedKey })).not.toBeNull();

    // Soft-delete copy within retention (10 days ago) -> STILL kept
    await db.artifact.update({ where: { id: copyFile.id }, data: { deletedAt: recentDeletedAt } });
    expect(await sweepFileVersions({ now, retentionDays: 30 })).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 0,
      purgedVersions: 0,
    });
    expect(await storage.headObject({ bucket: 'user', key: sharedKey })).not.toBeNull();

    // Once copy is ALSO past retention (40 days ago) -> single S3 delete + both FileVersion rows purged
    await db.withDeleted(() =>
      db.fileVersion.update({ where: { id: copyV1.id }, data: { deletedAt: expiredDeletedAt } }),
    );
    expect(await sweepFileVersions({ now, retentionDays: 30 })).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 1,
      purgedVersions: 2,
    });
    const [afterSource, afterCopy] = await db.withDeleted(() =>
      Promise.all([
        db.fileVersion.findUniqueOrThrow({ where: { id: sourceV1.id } }),
        db.fileVersion.findUniqueOrThrow({ where: { id: copyV1.id } }),
      ]),
    );
    expect(afterSource.status).toBe(FileVersionStatus.purged);
    expect(afterCopy.status).toBe(FileVersionStatus.purged);
    expect(await storage.headObject({ bucket: 'user', key: sharedKey })).toBeNull();
  });

  it('respects live/unreconciled ResourceBindings and only purges after the binding is deleted', async () => {
    const now = new Date();
    const expiredDeletedAt = new Date(now.getTime() - 45 * 86_400_000);
    const key = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
    await putTrackedObject(key);

    const { entity: boundFile } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'bound.png',
    });
    const { entity: v1 } = await createFileVersion({
      artifactId: boundFile.id,
      version: 1,
      key,
      status: FileVersionStatus.active,
    });
    const { entity: binding } = await createResourceBinding({
      ownerModel: 'User',
      userId: owner.id,
      targetModel: 'User',
      targetUserId: owner.id,
      bindingType: 'avatar',
      isUnique: true,
      sourceModel: 'Artifact',
      sourceArtifactId: boundFile.id,
    });

    // Same-owner delete stamps sourceDeletedAt while leaving binding alive
    await db.artifact.update({
      where: { id: boundFile.id },
      data: { deletedAt: expiredDeletedAt },
    });

    // Live binding blocks purge even past retention
    expect(await sweepFileVersions({ now, retentionDays: 30 })).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 0,
      purgedVersions: 0,
    });
    expect(await storage.headObject({ bucket: 'user', key })).not.toBeNull();

    // Deleting the binding unblocks purge
    await db.resourceBinding.update({ where: { id: binding.id }, data: { deletedAt: now } });
    expect(await sweepFileVersions({ now, retentionDays: 30 })).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 1,
      purgedVersions: 1,
    });
    expect(
      (await db.withDeleted(() => db.fileVersion.findUniqueOrThrow({ where: { id: v1.id } })))
        .status,
    ).toBe(FileVersionStatus.purged);
    expect(await storage.headObject({ bucket: 'user', key })).toBeNull();
  });

  it('resumes interrupted purging rows left by a prior crash, even if the parent artifact was revived mid-flight', async () => {
    const key = fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7());
    await putTrackedObject(key);

    const { entity: file } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'crashed.png',
    });
    const { entity: interrupted } = await createFileVersion({
      artifactId: file.id,
      version: 1,
      key,
      status: FileVersionStatus.purging,
      deletedAt: null, // simulates parent artifact revived while S3 delete was in flight
    });

    const result = await sweepFileVersions();
    expect(result).toEqual({
      expiredPending: 0,
      resumedKeys: 1,
      purgedKeys: 0,
      purgedVersions: 1,
    });
    expect(
      (
        await db.withDeleted(() =>
          db.fileVersion.findUniqueOrThrow({ where: { id: interrupted.id } }),
        )
      ).status,
    ).toBe(FileVersionStatus.purged);
    expect(await storage.headObject({ bucket: 'user', key })).toBeNull();
  });

  it('paginates past unpurgeable (shared/bound) keys so they never starve purgeable keys under tight batchLimit', async () => {
    const now = new Date();
    const expiredDeletedAt = new Date(now.getTime() - 40 * 86_400_000);

    // Keys chosen to sort strictly before the purgeable key: 00-bound < 01-shared < 99-purgeable
    const boundKey = fileStorageKey(
      fileStorageKeyNamespace.object,
      `00-bound-${Bun.randomUUIDv7()}`,
    );
    const sharedKey = fileStorageKey(
      fileStorageKeyNamespace.object,
      `01-shared-${Bun.randomUUIDv7()}`,
    );
    const purgeableKey = fileStorageKey(
      fileStorageKeyNamespace.object,
      `99-purgeable-${Bun.randomUUIDv7()}`,
    );
    await Promise.all([
      putTrackedObject(boundKey),
      putTrackedObject(sharedKey),
      putTrackedObject(purgeableKey),
    ]);

    const { entity: boundFile } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'bound-starve.png',
    });
    await createFileVersion({
      artifactId: boundFile.id,
      version: 1,
      key: boundKey,
      status: FileVersionStatus.active,
    });
    await createResourceBinding({
      ownerModel: 'User',
      userId: owner.id,
      targetModel: 'User',
      targetUserId: owner.id,
      bindingType: 'avatar',
      isUnique: true,
      sourceModel: 'Artifact',
      sourceArtifactId: boundFile.id,
    });
    await db.artifact.update({
      where: { id: boundFile.id },
      data: { deletedAt: expiredDeletedAt },
    });

    const { entity: sharedDeleted } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'shared-deleted.png',
      deletedAt: expiredDeletedAt,
    });
    await createFileVersion({
      artifactId: sharedDeleted.id,
      version: 1,
      key: sharedKey,
      status: FileVersionStatus.active,
      deletedAt: expiredDeletedAt,
    });
    const { entity: sharedLive } = await createArtifact({
      ownerModel: 'Organization',
      organizationId: org.id,
      kind: 'file',
      name: 'shared-live.png',
    });
    await createFileVersion({
      artifactId: sharedLive.id,
      version: 1,
      key: sharedKey,
      status: FileVersionStatus.active,
    });

    const { entity: purgeableFile } = await createArtifact({
      ownerModel: 'User',
      userId: owner.id,
      kind: 'file',
      name: 'purgeable.png',
      deletedAt: expiredDeletedAt,
    });
    const { entity: purgeableV1 } = await createFileVersion({
      artifactId: purgeableFile.id,
      version: 1,
      key: purgeableKey,
      status: FileVersionStatus.active,
      deletedAt: expiredDeletedAt,
    });

    // Even with batchLimit: 1 (smaller than the 2 skipped keys), purgeableKey is reached and purged
    const res = await sweepFileVersions({ now, retentionDays: 30, batchLimit: 1 });
    expect(res).toEqual({
      expiredPending: 0,
      resumedKeys: 0,
      purgedKeys: 1,
      purgedVersions: 1,
    });
    expect(
      (
        await db.withDeleted(() =>
          db.fileVersion.findUniqueOrThrow({ where: { id: purgeableV1.id } }),
        )
      ).status,
    ).toBe(FileVersionStatus.purged);
    expect(await storage.headObject({ bucket: 'user', key: purgeableKey })).toBeNull();
    expect(await storage.headObject({ bucket: 'user', key: boundKey })).not.toBeNull();
    expect(await storage.headObject({ bucket: 'user', key: sharedKey })).not.toBeNull();
  });

  it('rejects negative retentionDays or non-positive batchLimit', async () => {
    await expect(sweepFileVersions({ retentionDays: -1 })).rejects.toThrow(/non-negative/);
    await expect(sweepFileVersions({ batchLimit: 0 })).rejects.toThrow(/positive integer/);
  });
});
