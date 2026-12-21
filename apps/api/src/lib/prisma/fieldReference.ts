/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import { fieldOf, hasColumn, own, relationTarget } from '@inixiative/field-map';
import { db, type ModelName, toModelName } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  type BracketFieldReference,
  FIELD_REFERENCE_OPERATORS,
  isBracketFieldReference,
  isFieldReferenceOperator,
  stripRelationOperators,
} from '@template/shared/bracketQuery';
import { makeError } from '#/lib/errors';

export type FieldReferenceContext = {
  rootModel: ModelName;
  prefix: string;
  searchableFields: readonly string[];
  skipFieldValidation: boolean;
};

export const hasBracketFieldReference = (value: unknown): boolean => {
  if (isBracketFieldReference(value)) return true;
  if (Array.isArray(value)) return value.some(hasBracketFieldReference);
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).some(hasBracketFieldReference)
  );
};

const typeLabel = (field: FieldEntry): string =>
  field.kind === 'enum' ? `enum ${field.type}` : field.type;

const modelAtPrefix = (rootModel: ModelName, relationPrefix: string): ModelName | undefined => {
  if (!relationPrefix) return rootModel;
  const target = relationTarget(prismaMap, rootModel, relationPrefix);
  return target ? toModelName(target) : undefined;
};

const unwrapSameModelField = (nodeModel: ModelName, targetPath: string): string | undefined => {
  const segments = targetPath.split('.');
  if (segments.length === 1) return targetPath;
  if (segments.length !== 2) return undefined;
  const [relationName, targetRelationField] = segments as [string, string];
  const relation = fieldOf(prismaMap, nodeModel, relationName);
  if (
    relation?.kind === 'object' &&
    !relation.isList &&
    relation.fromFields?.length === 1 &&
    relation.toFields?.length === 1 &&
    relation.toFields[0] === targetRelationField
  ) {
    return relation.fromFields[0];
  }
  return undefined;
};

const crossModelError = (targetPath: string, nodeModel: ModelName) =>
  makeError({
    status: 400,
    message: `Field reference '${targetPath}' crosses out of ${nodeModel}. Field references only support fields on the same model.`,
  });

export const validateAndTransformFieldReference = (
  fieldReference: BracketFieldReference,
  field: FieldEntry,
  fieldPath: string,
  operator: string,
  context: FieldReferenceContext,
): unknown => {
  if (!isFieldReferenceOperator(operator)) {
    throw makeError({
      status: 400,
      message: `Operator '${operator}' on field '${fieldPath}' does not support field references. Supported: ${FIELD_REFERENCE_OPERATORS.join(', ')}.`,
    });
  }
  if (field.isList || (field.kind === 'scalar' && field.type === 'Json')) {
    throw makeError({
      status: 400,
      message: `Field '${fieldPath}' (${typeLabel(field)}) does not support field references.`,
    });
  }
  const relationPrefix = stripRelationOperators(context.prefix);
  const nodeModel = modelAtPrefix(context.rootModel, relationPrefix);
  if (!nodeModel) {
    throw makeError({
      status: 400,
      message: `Cannot resolve model for field reference on '${fieldPath}'.`,
    });
  }

  const targetPath = fieldReference.$field;
  const targetFieldName = unwrapSameModelField(nodeModel, targetPath);
  if (!targetFieldName) throw crossModelError(targetPath, nodeModel);

  // why: check searchability before prismaMap lookup so hidden/non-existent 1-segment fields and
  // unexposed 2-segment forward FKs do not leak schema names or bypass relation clamps.
  const targetSearchPath = relationPrefix
    ? `${relationPrefix}.${targetFieldName}`
    : targetFieldName;
  if (!context.skipFieldValidation && !context.searchableFields.includes(targetSearchPath)) {
    if (targetPath.includes('.')) throw crossModelError(targetPath, nodeModel);
    throw makeError({
      status: 400,
      message: `Field '${targetSearchPath}' is not searchable. Allowed fields: ${context.searchableFields.join(', ')}`,
    });
  }

  const targetField = fieldOf(prismaMap, nodeModel, targetFieldName);
  if (!targetField || !hasColumn(targetField)) {
    throw makeError({
      status: 400,
      message: `Field reference '${targetPath}' is not a scalar or enum field on ${nodeModel}.`,
    });
  }
  if (field.kind !== targetField.kind || field.type !== targetField.type || targetField.isList) {
    throw makeError({
      status: 400,
      message: `Field reference '${targetPath}' (${typeLabel(targetField)}) does not match '${fieldPath}' (${typeLabel(field)}).`,
    });
  }

  const delegateFields = db.delegate(nodeModel).fields;
  const prismaFieldReference = delegateFields ? own(delegateFields, targetFieldName) : undefined;
  if (prismaFieldReference === undefined) {
    throw makeError({
      status: 500,
      message: `Prisma delegate '${nodeModel}' has no field reference '${targetFieldName}'.`,
    });
  }
  // why: Prisma 7's scalar `not` takes a nested filter (`{ equals: <prismaFieldReference> }`), not a bare FieldRef.
  return operator === 'not' ? { equals: prismaFieldReference } : prismaFieldReference;
};
