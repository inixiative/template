import { describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { ArtifactKind, FileVersionStatus } from '@template/db/generated/client/enums';
import { createArtifact, createFileVersion, createUser } from '@template/db/test';
import { fileStorageKey, fileStorageKeyNamespace } from '@template/shared/artifact';

describe('fileVersionNumber hook', () => {
  const createFile = async () => {
    const { entity: user } = await createUser();
    return (await createArtifact({ kind: ArtifactKind.file, ownerModel: 'User', userId: user.id }))
      .entity;
  };

  const versionRow = (artifactId: string, extra: Record<string, unknown> = {}) => ({
    artifactId,
    key: fileStorageKey(fileStorageKeyNamespace.object, Bun.randomUUIDv7()),
    contentType: 'text/plain',
    size: 12,
    status: FileVersionStatus.active,
    ...extra,
  });

  it('auto-increments version per artifact monotonically, including across soft-deletes', async () => {
    const fileA = await createFile();
    const fileB = await createFile();

    const { entity: a1 } = await createFileVersion({ artifactId: fileA.id, version: 0 });
    const { entity: a2 } = await createFileVersion({ artifactId: fileA.id, version: 0 });
    const { entity: b1 } = await createFileVersion({ artifactId: fileB.id, version: 0 });

    expect(a1.version).toBe(1);
    expect(a2.version).toBe(2);
    expect(b1.version).toBe(1);

    await db.fileVersion.update({ where: { id: a2.id }, data: { deletedAt: new Date() } });
    const { entity: a3 } = await createFileVersion({ artifactId: fileA.id, version: 0 });
    expect(a3.version).toBe(3);
  });

  it('assigns sequential versions in createManyAndReturn and preserves explicit version numbers', async () => {
    const file = await createFile();

    const batch = await db.fileVersion.createManyAndReturn({
      data: [versionRow(file.id), versionRow(file.id)],
    });
    expect(batch.map((row) => row.version)).toEqual([1, 2]);

    const preserved = await db.fileVersion.createManyAndReturn({
      data: [
        versionRow(file.id, { version: 5 }),
        versionRow(file.id, { version: 8 }),
        versionRow(file.id),
      ],
    });
    expect(preserved.map((row) => row.version)).toEqual([5, 8, 9]);
  });
});
