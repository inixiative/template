/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db, HookTiming, registerDbHook } from '@template/db';
import { chunk } from 'es-toolkit';
import { extractRelationId, type RelationConnectInput } from '#/hooks/shared/extractRelationId';
import {
  CREATE_ACTIONS,
  HOOK_FETCH_CHUNK_SIZE,
  type HookRow,
  rowsBeingWritten,
} from '#/hooks/shared/hookRows';

const needsVersionAllocation = (row: HookRow): boolean =>
  row.version === undefined || row.version === 0;

const lockArtifactsAndFetchMaxVersions = (artifactIds: string[]): Promise<Map<string, number>> =>
  db.withDeleted(async () => {
    const maxStoredByArtifact = new Map<string, number>();
    for (const artifactIdChunk of chunk(artifactIds, HOOK_FETCH_CHUNK_SIZE)) {
      await db.findForUpdate('Artifact', { id: { in: artifactIdChunk } });
      const maxVersionRows = await db.fileVersion.groupBy({
        by: ['artifactId'],
        where: { artifactId: { in: artifactIdChunk } },
        _max: { version: true },
      });
      for (const { artifactId, _max } of maxVersionRows) {
        maxStoredByArtifact.set(artifactId, _max.version ?? 0);
      }
    }
    return maxStoredByArtifact;
  });

export const registerFileVersionNumberHook = () => {
  registerDbHook(
    'fileVersionNumber:create',
    'FileVersion',
    HookTiming.before,
    CREATE_ACTIONS,
    async (options) => {
      const rows = rowsBeingWritten(options);
      const pendingByArtifact = new Map<string, HookRow[]>();
      const maxExplicitByArtifact = new Map<string, number>();

      for (const row of rows) {
        const artifactId = extractRelationId(
          'FileVersion',
          row.artifactId as string | null | undefined,
          row.artifact as RelationConnectInput | undefined,
          'artifact',
        );
        if (!artifactId) continue;
        if (needsVersionAllocation(row)) {
          const list = pendingByArtifact.get(artifactId) ?? [];
          list.push(row);
          pendingByArtifact.set(artifactId, list);
        } else if (typeof row.version === 'number') {
          const previous = maxExplicitByArtifact.get(artifactId) ?? 0;
          if (row.version > previous) maxExplicitByArtifact.set(artifactId, row.version);
        }
      }

      if (pendingByArtifact.size === 0) return;

      const maxStoredByArtifact = await lockArtifactsAndFetchMaxVersions(
        [...pendingByArtifact.keys()].sort(),
      );
      for (const [artifactId, pendingRows] of pendingByArtifact) {
        let nextVersion =
          Math.max(
            maxStoredByArtifact.get(artifactId) ?? 0,
            maxExplicitByArtifact.get(artifactId) ?? 0,
          ) + 1;
        for (const row of pendingRows) row.version = nextVersion++;
      }
    },
  );
};
