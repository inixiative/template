/**
 * @atlas
 * @kind handler
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { separatedKey } from '@inixiative/field-map';
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import { resourceBindingTypeDefinition } from '@template/shared/resourceBinding';
import { castArray, isPlainObject } from 'lodash-es';
import {
  type BoundArtifactCheck,
  validateBoundArtifacts,
} from '#/hooks/resourceBinding/validateBoundArtifacts';
import {
  type SingleCardinalityEntry,
  validateSingleCardinality,
  validateTargetsNotDeleted,
} from '#/hooks/resourceBinding/validateTargetAndCardinality';
import { CREATE_ACTIONS, rowsAfterWrite, UPDATE_AND_UPSERT_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import {
  isResourceBindingTargetMatchingOwner,
  type ResourceBindingTargetColumns,
  resourceBindingTargetWhere,
  targetColumnsOfRow,
} from '#/modules/resourceBinding/validations/resolveResourceBindingTarget';
import { validateResourceBindingTypeAndSource } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';

type BindingWrite = Partial<ResourceBinding>;

const singleCardinalityEntryFor = (
  row: BindingWrite,
  target: ResourceBindingTargetColumns,
  bindingType: string,
): SingleCardinalityEntry | null => {
  if (!target.targetModel) return null;
  const where = { ...resourceBindingTargetWhere(target), bindingType };
  return {
    scopeKey: separatedKey(...Object.values(where)),
    where,
    targetModel: target.targetModel,
    bindingType,
    rowId: typeof row.id === 'string' ? row.id : undefined,
  };
};

const validateCreatedRows = async (notDeletedRows: BindingWrite[]): Promise<void> => {
  const targets: ResourceBindingTargetColumns[] = [];
  const singleScopeEntries: SingleCardinalityEntry[] = [];
  const artifactChecks: BoundArtifactCheck[] = [];

  for (const row of notDeletedRows) {
    if (!row.sourceModel || !row.ownerModel) continue;
    const target = targetColumnsOfRow(row);
    const bindingType = row.bindingType ?? null;
    const definition = validateResourceBindingTypeAndSource(target.targetModel, bindingType, {
      sourceModel: row.sourceModel,
      sourceArtifactId: row.sourceArtifactId,
      url: row.url,
    });

    if (
      !isResourceBindingTargetMatchingOwner(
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
        message: `Target ${target.targetModel} must match this ${row.ownerModel}`,
      });
    }

    if (target.targetModel) targets.push(target);

    if (row.sourceModel === ResourceBindingSourceModel.Artifact && row.sourceArtifactId) {
      artifactChecks.push({
        artifactId: row.sourceArtifactId,
        bindingType,
        definition,
      });
    }

    if (definition?.cardinality === 'single' && bindingType) {
      const entry = singleCardinalityEntryFor(row, target, bindingType);
      if (entry) singleScopeEntries.push(entry);
    }
  }

  await validateTargetsNotDeleted(targets);
  await validateBoundArtifacts(artifactChecks);
  await validateSingleCardinality(singleScopeEntries);
};

export const registerResourceBindingHook = () => {
  registerDbHook<ResourceBinding>(
    'resourceBinding',
    'ResourceBinding',
    HookTiming.before,
    CREATE_ACTIONS,
    async (options) => {
      const notDeletedRows = rowsAfterWrite(options).filter((row) => !row.deletedAt);
      if (notDeletedRows.length === 0) return;
      await validateCreatedRows(notDeletedRows);
    },
  );

  registerDbHook<ResourceBinding>(
    'resourceBinding:revive',
    'ResourceBinding',
    HookTiming.before,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options) => {
      if (options.action === DbAction.upsert && !options.previous) {
        const notDeletedRows = rowsAfterWrite(options).filter((row) => !row.deletedAt);
        if (notDeletedRows.length > 0) await validateCreatedRows(notDeletedRows);
        return;
      }

      const args = (isPlainObject(options.args) ? options.args : {}) as Record<string, unknown>;
      const writeData = (options.action === DbAction.upsert ? args.update : args.data) as
        | Record<string, unknown>
        | undefined;
      if (!writeData || !isPlainObject(writeData) || !('deletedAt' in writeData)) return;

      const previousRows = castArray(options.previous ?? []) as BindingWrite[];
      const revivingRows = rowsAfterWrite(options).filter(
        (row, index) => previousRows[index]?.deletedAt != null && !row.deletedAt,
      );
      if (revivingRows.length === 0) return;

      const targets: ResourceBindingTargetColumns[] = [];
      const singleScopeEntries: SingleCardinalityEntry[] = [];
      for (const row of revivingRows) {
        const target = targetColumnsOfRow(row);
        if (target.targetModel) targets.push(target);
        const bindingType = row.bindingType ?? null;
        const definition = bindingType ? resourceBindingTypeDefinition(bindingType) : null;
        if (definition?.cardinality === 'single' && bindingType) {
          const entry = singleCardinalityEntryFor(row, target, bindingType);
          if (entry) singleScopeEntries.push(entry);
        }
      }
      await validateTargetsNotDeleted(targets);
      await validateSingleCardinality(singleScopeEntries);
    },
  );
};
