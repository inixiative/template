/**
 * @atlas
 * @kind handler
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:redis, primitive:errors
 */
import {
  childWhereForParentAlongEdge,
  DbAction,
  db,
  type HookOptions,
  HookTiming,
  parentEdgeOf,
  registerDbHook,
  rowPolymorphicAxisPointsAt,
} from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { ResourceBindingTypeDefinition } from '@template/shared/resourceBinding';
import { castArray, groupBy, isPlainObject } from 'lodash-es';
import { WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validateResourceBindingTypeAndSource } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';

type BindingWrite = Partial<ResourceBinding>;

const isRecord = (value: unknown): value is Record<string, unknown> => isPlainObject(value);

const merge = (previous: unknown, data: unknown): BindingWrite => ({
  ...(isRecord(previous) ? previous : {}),
  ...(isRecord(data) ? data : {}),
});

const rowsAfterWrite = ({
  action,
  args,
  previous,
}: HookOptions<ResourceBinding>): BindingWrite[] => {
  const { data, create, update } = (isRecord(args) ? args : {}) as Record<string, unknown>;
  switch (action) {
    case DbAction.create:
    case DbAction.createManyAndReturn:
      return castArray(data).filter(isRecord) as BindingWrite[];
    case DbAction.update:
      return [merge(previous, data)];
    case DbAction.updateManyAndReturn:
      return castArray(previous ?? []).map((row) => merge(row, data));
    case DbAction.upsert:
      return [previous ? merge(previous, update) : merge(undefined, create)];
    default:
      return [];
  }
};

export const registerResourceBindingHook = () => {
  registerDbHook<ResourceBinding>(
    'resourceBinding',
    'ResourceBinding',
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      const activeRows = rowsAfterWrite(options).filter((row) => !row.deletedAt);
      if (activeRows.length === 0) return;

      const singleScopeEntries: {
        scopeKey: string;
        where: Record<string, string>;
        resourceModel: string;
        bindingType: string;
        rowId?: string;
      }[] = [];

      const artifactKindChecks: {
        artifactId: string;
        bindingType: string;
        definition: ResourceBindingTypeDefinition;
      }[] = [];

      const parentEdge = parentEdgeOf('ResourceBinding')!;

      for (const row of activeRows) {
        if (!row.resourceModel || !row.bindingType || !row.sourceModel) continue;
        const definition = validateResourceBindingTypeAndSource(
          row.resourceModel,
          row.bindingType,
          {
            sourceModel: row.sourceModel,
            sourceArtifactId: row.sourceArtifactId,
            url: row.url,
          },
        );

        if (
          row.sourceModel === ResourceBindingSourceModel.Artifact &&
          typeof row.sourceArtifactId === 'string'
        ) {
          artifactKindChecks.push({
            artifactId: row.sourceArtifactId,
            bindingType: row.bindingType,
            definition,
          });
        }

        if (definition.cardinality === 'single') {
          const resource = rowPolymorphicAxisPointsAt(
            row as Record<string, unknown>,
            'ResourceBinding',
            'resourceModel',
          );
          if (!resource) continue;
          const resourceColumns = childWhereForParentAlongEdge(
            'ResourceBinding',
            parentEdge,
            resource as Parameters<typeof childWhereForParentAlongEdge>[2],
          );
          if (!resourceColumns) continue;
          singleScopeEntries.push({
            scopeKey: `${resource.model}:${resource.id}:${row.bindingType}`,
            where: { ...resourceColumns, bindingType: row.bindingType },
            resourceModel: resource.model,
            bindingType: row.bindingType,
            rowId: typeof row.id === 'string' ? row.id : undefined,
          });
        }
      }

      if (artifactKindChecks.length > 0) {
        const artifactIds = [...new Set(artifactKindChecks.map((check) => check.artifactId))];
        const artifacts = await db.artifact.findMany({
          where: { id: { in: artifactIds } },
          select: { id: true, kind: true },
        });
        const kindById = new Map(artifacts.map((artifact) => [artifact.id, artifact.kind]));
        for (const check of artifactKindChecks) {
          const kind = kindById.get(check.artifactId);
          if (kind && !check.definition.accepts.kinds.includes(kind)) {
            throw makeError({
              status: 422,
              message: `Binding type '${check.bindingType}' does not accept artifact kind '${kind}'`,
            });
          }
        }
      }

      if (singleScopeEntries.length === 0) return;

      const byScope = groupBy(singleScopeEntries, (entry) => entry.scopeKey);
      for (const scopeKey of Object.keys(byScope).sort()) {
        const entries = byScope[scopeKey]!;
        const sample = entries[0]!;
        if (entries.length > 1) {
          throw makeError({
            status: 409,
            message: `Binding type '${sample.bindingType}' allows only one active binding per ${sample.resourceModel}`,
          });
        }

        const ownIds = entries
          .map((entry) => entry.rowId)
          .filter((id): id is string => typeof id === 'string');

        const existing = db.isInTxn()
          ? await db.findForUpdate<ResourceBinding>('ResourceBinding', sample.where, {
              upserting: true,
            })
          : await db.resourceBinding.findMany({ where: sample.where });

        const conflicting = existing.find((row) => !ownIds.includes(row.id));
        if (conflicting) {
          throw makeError({
            status: 409,
            message: `Binding type '${sample.bindingType}' already has an active binding on this ${sample.resourceModel}`,
          });
        }
      }
    },
  );
};
