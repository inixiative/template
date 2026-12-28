/**
 * @atlas
 * @kind registry
 * @uses infrastructure:prisma
 */
import {
  ATTRIBUTE_MODELS,
  type ModelName,
  partyKeyColumns,
  polymorphismConfigForModel,
  toModelName,
} from '@template/db';
import { foreignKeyColumns } from '@template/db/lens';
import { mapKeys, mapValues, uniq } from 'es-toolkit';
import { polymorphismImmutableFields } from '#/hooks/falsePolymorphism/toImmutableFields';

// Fields that should never be modified on any model
const GLOBAL_IMMUTABLE_FIELDS = ['id', 'createdAt'] as const;

type ImmutableFieldsOverride = {
  exclude?: string[];
  include?: string[];
  refuse?: string[];
  refuseOnceSet?: string[];
};

const baseImmutableFieldsOverrides: Partial<Record<ModelName, ImmutableFieldsOverride>> = {
  ...polymorphismImmutableFields,
  Space: { exclude: ['organizationId'] },
  // A changed entitlement is a removed row and a new one; only its tombstones move.
  Entitlement: {
    include: polymorphismImmutableFields.Entitlement?.include,
    refuse: [
      ...(polymorphismImmutableFields.Entitlement?.refuse ?? []),
      'resource',
      'actions',
      'where',
      'lens',
      'sourcePath',
    ],
  },
  Tag: {
    ...polymorphismImmutableFields.Tag,
    refuse: [...(polymorphismImmutableFields.Tag?.refuse ?? []), 'tagCategoryId'],
  },
  Integration: {
    ...polymorphismImmutableFields.Integration,
    refuse: [
      ...(polymorphismImmutableFields.Integration?.refuse ?? []),
      'provider',
      'integrationFamilyId',
    ],
    refuseOnceSet: ['configuration.url'],
  },
  IntegrationFamily: {
    ...polymorphismImmutableFields.IntegrationFamily,
    refuse: [...(polymorphismImmutableFields.IntegrationFamily?.refuse ?? []), 'key'],
  },
  ProjectIntegration: {
    refuse: ['projectId', 'integrationId'],
  },
  ProjectIntegrationResource: {
    exclude: ['projectIntegrationId'],
    refuse: ['projectId', 'integrationResourceId'],
  },
  CommunicationLog: {
    ...polymorphismImmutableFields.CommunicationLog,
    exclude: ['emailTemplateId', 'emailTemplateAuditLogId'],
  },
  Artifact: {
    include: ['kind'],
    exclude: ['userId', 'organizationId', 'spaceId'],
  },
  ArtifactPlacement: {
    exclude: ['containerArtifactId'],
    refuse: ['artifactId'],
  },
  FileVersion: {
    refuse: ['version', 'revertedFrom'],
  },
  ResourceBinding: {
    ...polymorphismImmutableFields.ResourceBinding,
    // why: copy-on-revoke shifts sourceArtifactId in place to the preserved copy while PATCH schemas forbid changing it.
    exclude: ['sourceArtifactId'],
    refuse: uniq([
      ...(polymorphismImmutableFields.ResourceBinding?.refuse ?? []),
      ...(polymorphismConfigForModel('ResourceBinding')?.axes.flatMap((axis) => [
        axis.field,
        ...partyKeyColumns(axis),
      ]) ?? []),
      'url',
      'bindingType',
    ]).filter((field) => field !== 'sourceArtifactId'),
  },
  WebhookSubscription: {
    ...polymorphismImmutableFields.WebhookSubscription,
    include: [...(polymorphismImmutableFields.WebhookSubscription?.include ?? []), 'resourceModel'],
  },
  Passkey: {
    refuse: ['credentialId', 'publicKey', 'rpId'],
  },
};

export const ImmutableFieldsOverrides: Partial<Record<ModelName, ImmutableFieldsOverride>> = {
  ...baseImmutableFieldsOverrides,
  ...mapValues(
    mapKeys(ATTRIBUTE_MODELS, (_, accessor) => toModelName(accessor)),
    (config, modelName) => {
      const existing = baseImmutableFieldsOverrides[modelName as ModelName];
      return {
        ...existing,
        refuse: uniq([
          ...(existing?.refuse ?? []),
          ...(config.locatorField ? [config.locatorField] : []),
        ]),
      };
    },
  ),
};

const immutableFieldsCache = new Map<ModelName, readonly string[]>();

export const clearImmutableFieldsCache = (model?: ModelName): void => {
  if (model) immutableFieldsCache.delete(model);
  else immutableFieldsCache.clear();
};

export const setImmutableFieldsCache = (model: ModelName, fields: readonly string[]): void => {
  immutableFieldsCache.set(model, fields);
};

export const immutableFieldsForModel = (model: ModelName): readonly string[] => {
  if (immutableFieldsCache.has(model)) return immutableFieldsCache.get(model)!;

  const overrides = ImmutableFieldsOverrides[model];

  let fields = [...GLOBAL_IMMUTABLE_FIELDS, ...foreignKeyColumns(model)];
  if (overrides?.exclude?.length) fields = fields.filter((f) => !overrides.exclude!.includes(f));
  if (overrides?.include?.length) fields = [...fields, ...overrides.include];

  const result = uniq(fields);
  immutableFieldsCache.set(model, result);
  return result;
};

export const fieldsRefusedAfterCreate = (model: ModelName): readonly string[] =>
  ImmutableFieldsOverrides[model]?.refuse ?? [];

export const pathsRefusedOnceSet = (model: ModelName): readonly string[] =>
  ImmutableFieldsOverrides[model]?.refuseOnceSet ?? [];
