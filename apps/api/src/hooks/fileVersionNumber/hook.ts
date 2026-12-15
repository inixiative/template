/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { DbAction, db, HookTiming, registerDbHook } from '@template/db';
import { castArray } from 'lodash-es';

type FileVersionCreateRow = Record<string, unknown>;

const artifactIdOf = (row: FileVersionCreateRow): string | null => {
  if (typeof row.artifactId === 'string' && row.artifactId.length > 0) return row.artifactId;
  const connect = (row.artifact as { connect?: { id?: unknown } } | undefined)?.connect;
  return typeof connect?.id === 'string' && connect.id.length > 0 ? connect.id : null;
};

const needsVersionAllocation = (row: FileVersionCreateRow): boolean =>
  row.version === undefined || row.version === null || row.version === 0;

export const registerFileVersionNumberHook = () => {
  registerDbHook(
    'fileVersionNumber:create',
    'FileVersion',
    HookTiming.before,
    [DbAction.create, DbAction.createManyAndReturn],
    async ({ args }) => {
      if (!args || typeof args !== 'object') return;
      const data = (args as Record<string, unknown>).data;
      if (data === undefined) return;
      const rows = castArray(data) as FileVersionCreateRow[];

      const pendingByArtifact = new Map<string, FileVersionCreateRow[]>();
      const maxExplicitByArtifact = new Map<string, number>();

      for (const row of rows) {
        const artifactId = artifactIdOf(row);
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

      await db.withDeleted(async () => {
        for (const [artifactId, artifactRows] of pendingByArtifact) {
          const result = await db.fileVersion.aggregate({
            where: { artifactId },
            _max: { version: true },
          });
          let nextVersion =
            Math.max(result._max.version ?? 0, maxExplicitByArtifact.get(artifactId) ?? 0) + 1;
          for (const row of artifactRows) {
            row.version = nextVersion++;
          }
        }
      });
    },
  );
};
