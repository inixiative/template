/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db, HookTiming, registerDbHook } from '@template/db';
import { extractRelationId, type RelationConnectInput } from '#/hooks/shared/extractRelationId';
import { CREATE_ACTIONS, type HookRow, rowsBeingWritten } from '#/hooks/shared/hookRows';

const needsVersionAllocation = (row: HookRow): boolean =>
  row.version === undefined || row.version === 0;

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

      const artifactIds = [...pendingByArtifact.keys()].sort();
      await db.withDeleted(async () => {
        for (const artifactId of artifactIds) {
          if (db.isInTxn()) await db.findForUpdate('Artifact', { id: artifactId });
          const result = await db.fileVersion.aggregate({
            where: { artifactId },
            _max: { version: true },
          });
          let nextVersion =
            Math.max(result._max.version ?? 0, maxExplicitByArtifact.get(artifactId) ?? 0) + 1;
          for (const row of pendingByArtifact.get(artifactId)!) {
            row.version = nextVersion++;
          }
        }
      });
    },
  );
};
