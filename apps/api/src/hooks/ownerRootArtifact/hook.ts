/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { DbAction, db, type HookOptions, HookTiming, registerDbHook } from '@template/db';
import { ArtifactKind, ArtifactOwnerModel } from '@template/db/generated/client/enums';
import { sortBy, uniqBy } from 'es-toolkit';
import { changedPairs, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { runAfterReviveCascade } from '#/hooks/softDeleteCascade/reviveCascade';
import {
  artifactOwner,
  ownerColumns,
  ownerRefForRow,
} from '#/modules/artifact/services/artifactOwner';

export const registerOwnerRootArtifactHook = () => {
  for (const model of Object.values(ArtifactOwnerModel)) {
    registerDbHook(
      `ownerRootArtifact:${model}`,
      model,
      HookTiming.after,
      WRITE_ACTIONS,
      async (options: HookOptions) => {
        const isCreate =
          options.action === DbAction.create || options.action === DbAction.createManyAndReturn;
        const owners = changedPairs(options).flatMap(({ result, previous }) => {
          if (!result || result.deletedAt != null) return [];
          // why: upsert inserts have previous === undefined; only skip updates where the row was already not-deleted.
          if (!isCreate && previous != null && previous.deletedAt == null) return [];
          const ref = ownerRefForRow(model, result);
          if (!ref) return [];
          const columns = ownerColumns(ref);
          const { ownerModel, ownerId } = artifactOwner(columns);
          return [{ key: `${ownerModel}:${ownerId}`, columns }];
        });
        if (!owners.length) return;

        const sortedColumns = sortBy(
          uniqBy(owners, (item) => item.key),
          [(item) => item.key],
        ).map((owner) => owner.columns);
        const createMissingOwnerRootArtifacts = async () => {
          await db.withoutDeleted(() =>
            db.artifact.createManyAndReturn({
              data: sortedColumns.map((columns) => ({
                ...columns,
                kind: ArtifactKind.root,
                name: 'Root',
              })),
              skipDuplicates: true,
            }),
          );
        };
        await (isCreate
          ? createMissingOwnerRootArtifacts()
          : runAfterReviveCascade(createMissingOwnerRootArtifacts));
      },
    );
  }
};
