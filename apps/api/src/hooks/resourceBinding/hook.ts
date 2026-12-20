/**
 * @atlas
 * @kind handler
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { separatedKey } from '@inixiative/field-map';
import {
  DbAction,
  db,
  type HookOptions,
  HookTiming,
  polymorphicKeyColumns,
  registerDbHook,
} from '@template/db';
import type { Artifact, ResourceBinding } from '@template/db/generated/client/client';
import {
  ArtifactKind,
  FileVersionStatus,
  ReadAccess,
  ResourceBindingSourceModel,
  ResourceBindingTargetModel,
} from '@template/db/generated/client/enums';
import {
  isResourceBindingContentTypeAllowed,
  type ResourceBindingTypeDefinition,
  resourceBindingTypeDefinition,
} from '@template/shared/resourceBinding';
import { castArray, groupBy, uniq } from 'lodash-es';
import {
  CREATE_ACTIONS,
  fetchRowsById,
  rowsAfterWrite,
  UPDATE_AND_UPSERT_ACTIONS,
} from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';
import {
  isResourceBindingTargetWithinOwner,
  type ResourceBindingTargetColumns,
  resourceBindingTargetWhere,
  targetColumnsOfRow,
} from '#/modules/resourceBinding/validations/resolveResourceBindingTarget';
import { validateResourceBindingTypeAndSource } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';

type BindingWrite = Partial<ResourceBinding>;

type SingleScopeEntry = {
  scopeKey: string;
  where: Record<string, string>;
  targetModel: string;
  bindingType: string;
  rowId?: string;
};

type ArtifactCheck = {
  artifactId: string;
  bindingType: string | null;
  definition: ResourceBindingTypeDefinition | null;
};

const singleScopeEntryFor = (
  row: BindingWrite,
  target: ResourceBindingTargetColumns,
  bindingType: string,
): SingleScopeEntry => {
  if (!target.targetModel) {
    throw makeError({
      status: 422,
      message: `Binding type '${bindingType}' requires a targetModel`,
    });
  }
  const targetKeyColumns = polymorphicKeyColumns(
    'ResourceBinding',
    'targetModel',
    target.targetModel,
  );
  const targetKeyValues = targetKeyColumns.map(
    (column) => target[column as keyof ResourceBindingTargetColumns],
  );
  if (targetKeyValues.some((value) => typeof value !== 'string')) {
    throw makeError({
      status: 422,
      message: `Target ${target.targetModel} is missing required key columns`,
    });
  }
  return {
    scopeKey: separatedKey(target.targetModel, ...(targetKeyValues as string[]), bindingType),
    where: { ...resourceBindingTargetWhere(target), bindingType },
    targetModel: target.targetModel,
    bindingType,
    rowId: typeof row.id === 'string' ? row.id : undefined,
  };
};

const validateTargetLive = async (target: ResourceBindingTargetColumns): Promise<void> => {
  if (!target.targetModel) return;
  const exists = await db.withoutDeleted(async () => {
    switch (target.targetModel) {
      case ResourceBindingTargetModel.User:
        return db.user.findUnique({ where: { id: target.targetUserId! }, select: { id: true } });
      case ResourceBindingTargetModel.Organization:
        return db.organization.findUnique({
          where: { id: target.targetOrganizationId! },
          select: { id: true },
        });
      case ResourceBindingTargetModel.Space:
        return db.space.findUnique({ where: { id: target.targetSpaceId! }, select: { id: true } });
      case ResourceBindingTargetModel.OrganizationUser:
        return db.organizationUser.findUnique({
          where: {
            organizationId_userId: {
              organizationId: target.targetOrganizationId!,
              userId: target.targetUserId!,
            },
          },
          select: { id: true },
        });
      case ResourceBindingTargetModel.SpaceUser:
        return db.spaceUser.findUnique({
          where: {
            organizationId_spaceId_userId: {
              organizationId: target.targetOrganizationId!,
              spaceId: target.targetSpaceId!,
              userId: target.targetUserId!,
            },
          },
          select: { id: true },
        });
      case ResourceBindingTargetModel.CustomerRelationship:
        return db.customerRelationship.findUnique({
          where: { id: target.targetCustomerRelationshipId! },
          select: { id: true },
        });
    }
  });
  if (!exists) {
    throw makeError({ status: 404, message: `Target ${target.targetModel} not found` });
  }
};

const validateBoundArtifacts = async (checks: ArtifactCheck[]): Promise<void> => {
  if (checks.length === 0) return;
  const artifactsById = await fetchRowsById<Pick<Artifact, 'id' | 'kind' | 'effectiveReadAccess'>>(
    'Artifact',
    uniq(checks.map((check) => check.artifactId)),
    { id: true, kind: true, effectiveReadAccess: true },
  );

  const mimeChecks: {
    artifactId: string;
    bindingType: string;
    definition: ResourceBindingTypeDefinition;
  }[] = [];

  for (const check of checks) {
    const artifact = artifactsById[check.artifactId];
    if (!artifact) {
      throw makeError({ status: 404, message: 'Artifact not found' });
    }
    validateNotRootArtifact(artifact, 'Root artifacts cannot be bound');

    if (!check.definition) continue;
    if (!check.definition.accepts.kinds.includes(artifact.kind)) {
      throw makeError({
        status: 422,
        message: `Binding type '${check.bindingType}' does not accept artifact kind '${artifact.kind}'`,
      });
    }
    if (check.definition.requiresPublic && artifact.effectiveReadAccess !== ReadAccess.public) {
      throw makeError({
        status: 422,
        message: `Public binding type '${check.bindingType}' requires an artifact with public read access`,
      });
    }
    if (
      artifact.kind === ArtifactKind.file &&
      check.definition.accepts.contentTypePrefixes?.length &&
      check.bindingType
    ) {
      mimeChecks.push({
        artifactId: artifact.id,
        bindingType: check.bindingType,
        definition: check.definition,
      });
    }
  }

  for (const mimeCheck of mimeChecks) {
    const latestVersion = await db.fileVersion.findFirst({
      where: { artifactId: mimeCheck.artifactId, status: FileVersionStatus.active },
      orderBy: { version: 'desc' },
      select: { contentType: true },
    });
    if (!latestVersion) {
      throw makeError({
        status: 422,
        message: `Binding type '${mimeCheck.bindingType}' requires a file with an active uploaded version`,
      });
    }
    if (!isResourceBindingContentTypeAllowed(mimeCheck.definition, latestVersion.contentType)) {
      throw makeError({
        status: 422,
        message: `File contentType '${latestVersion.contentType}' is not accepted by binding type '${mimeCheck.bindingType}'`,
      });
    }
  }
};

const validateSingleCardinality = async (entries: SingleScopeEntry[]): Promise<void> => {
  if (entries.length === 0) return;
  const byScope = groupBy(entries, (entry) => entry.scopeKey);
  for (const scopeKey of Object.keys(byScope).sort()) {
    const group = byScope[scopeKey]!;
    const sample = group[0]!;
    if (group.length > 1) {
      throw makeError({
        status: 409,
        message: `Binding type '${sample.bindingType}' allows only one active binding per ${sample.targetModel}`,
      });
    }

    const ownIds = group
      .map((entry) => entry.rowId)
      .filter((id): id is string => typeof id === 'string');

    const existing = await db.findForUpdate<ResourceBinding>('ResourceBinding', sample.where, {
      upserting: true,
    });
    if (existing.some((row) => !ownIds.includes(row.id))) {
      throw makeError({
        status: 409,
        message: `Binding type '${sample.bindingType}' already has an active binding on this ${sample.targetModel}`,
      });
    }
  }
};

const validateCreatedRows = async (notDeletedRows: BindingWrite[]): Promise<void> => {
  const singleScopeEntries: SingleScopeEntry[] = [];
  const artifactChecks: ArtifactCheck[] = [];

  for (const row of notDeletedRows) {
    if (!row.ownerModel || !row.sourceModel) {
      throw makeError({
        status: 422,
        message: 'ResourceBinding requires ownerModel and sourceModel',
      });
    }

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
        message: `Target ${target.targetModel} must match this ${row.ownerModel}`,
      });
    }

    await validateTargetLive(target);

    if (row.sourceModel === ResourceBindingSourceModel.Artifact) {
      artifactChecks.push({
        artifactId: row.sourceArtifactId!,
        bindingType,
        definition,
      });
    }

    if (definition?.cardinality === 'single' && bindingType) {
      singleScopeEntries.push(singleScopeEntryFor(row, target, bindingType));
    }
  }

  await validateBoundArtifacts(artifactChecks);
  await validateSingleCardinality(singleScopeEntries);
};

const previousRowsOf = (options: HookOptions<ResourceBinding>): BindingWrite[] => {
  if (options.action === DbAction.updateManyAndReturn) {
    return castArray(options.previous ?? []) as BindingWrite[];
  }
  return options.previous ? [options.previous as BindingWrite] : [];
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

  // Connector fields are refused on update by immutableFields; only revivals (deletedAt -> null)
  // and upsert creates can newly violate target liveness or single-cardinality invariants.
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

      const previousRows = previousRowsOf(options);
      const nextRows = rowsAfterWrite(options);
      const revivingRows = nextRows.filter(
        (row, index) => previousRows[index]?.deletedAt != null && !row.deletedAt,
      );
      if (revivingRows.length === 0) return;

      const singleScopeEntries: SingleScopeEntry[] = [];
      for (const row of revivingRows) {
        const target = targetColumnsOfRow(row);
        await validateTargetLive(target);
        const bindingType = row.bindingType ?? null;
        const definition = bindingType ? resourceBindingTypeDefinition(bindingType) : null;
        if (definition?.cardinality === 'single' && bindingType) {
          singleScopeEntries.push(singleScopeEntryFor(row, target, bindingType));
        }
      }
      await validateSingleCardinality(singleScopeEntries);
    },
  );
};
