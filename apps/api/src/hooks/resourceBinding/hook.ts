/**
 * @atlas
 * @kind handler
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import {
  DbAction,
  db,
  type HookOptions,
  HookTiming,
  polymorphicKeyColumns,
  registerDbHook,
} from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ArtifactKind, ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { ResourceBindingTypeDefinition } from '@template/shared/resourceBinding';
import { castArray, groupBy, isPlainObject } from 'lodash-es';
import { WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import {
  isResourceBindingTargetWithinOwner,
  type ResourceBindingTargetColumns,
  resourceBindingTargetWhere,
} from '#/modules/resourceBinding/validations/validateResourceBindingTarget';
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

const targetColumnsOfRow = (row: BindingWrite): ResourceBindingTargetColumns => ({
  targetModel: row.targetModel ?? null,
  targetUserId: row.targetUserId ?? null,
  targetOrganizationId: row.targetOrganizationId ?? null,
  targetSpaceId: row.targetSpaceId ?? null,
  targetCustomerRelationshipId: row.targetCustomerRelationshipId ?? null,
});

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
        where: Record<string, unknown>;
        targetModel: string;
        bindingType: string;
        rowId?: string;
      }[] = [];

      const artifactKindChecks: {
        artifactId: string;
        bindingType: string | null;
        definition: ResourceBindingTypeDefinition | null;
      }[] = [];

      for (const row of activeRows) {
        if (!row.ownerModel || !row.sourceModel) continue;

        const target = targetColumnsOfRow(row);
        const bindingType = row.bindingType ?? null;
        const definition = validateResourceBindingTypeAndSource(target.targetModel, bindingType, {
          sourceModel: row.sourceModel,
          sourceArtifactId: row.sourceArtifactId,
          url: row.url,
        });

        if (
          !isResourceBindingTargetWithinOwner(
            {
              ownerModel: row.ownerModel,
              userId: row.userId ?? null,
              organizationId: row.organizationId ?? null,
              spaceId: row.spaceId ?? null,
            },
            target,
          )
        ) {
          throw makeError({
            status: 422,
            message: `Target ${target.targetModel} does not belong to this ${row.ownerModel}`,
          });
        }

        if (
          row.sourceModel === ResourceBindingSourceModel.Artifact &&
          typeof row.sourceArtifactId === 'string'
        ) {
          artifactKindChecks.push({
            artifactId: row.sourceArtifactId,
            bindingType,
            definition,
          });
        }

        if (definition?.cardinality === 'single' && target.targetModel && bindingType) {
          const targetKeyCols = polymorphicKeyColumns(
            'ResourceBinding',
            'targetModel',
            target.targetModel,
          );
          const targetKeyValues = targetKeyCols.map(
            (column) => target[column as keyof ResourceBindingTargetColumns],
          );
          if (targetKeyValues.some((value) => typeof value !== 'string')) continue;

          singleScopeEntries.push({
            scopeKey: `${target.targetModel}:${targetKeyValues.join(':')}:${bindingType}`,
            where: { ...resourceBindingTargetWhere(target), bindingType },
            targetModel: target.targetModel,
            bindingType,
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
          if (!kind) continue;
          if (kind === ArtifactKind.root) {
            throw makeError({ status: 422, message: 'Root artifacts cannot be bound' });
          }
          if (check.definition && !check.definition.accepts.kinds.includes(kind)) {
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
            message: `Binding type '${sample.bindingType}' allows only one active binding per ${sample.targetModel}`,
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
            message: `Binding type '${sample.bindingType}' already has an active binding on this ${sample.targetModel}`,
          });
        }
      }
    },
  );
};
