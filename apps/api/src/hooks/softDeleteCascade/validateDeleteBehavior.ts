/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { fieldOf, hasColumn, isScalarField } from '@inixiative/field-map';
import {
  HARD_DELETE_ON_TOMBSTONE,
  hasDeletedAt,
  isHardDeletedOnTombstone,
  isModelName,
  modelNames,
  SINGLETON_ON_REVIVE,
  type SingletonOnReviveRule,
  SKIP_REVIVE,
  SOFT_DELETE_MODEL_SET,
  SOFT_DELETE_MODELS,
} from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  fieldsRefusedAfterCreate,
  immutableFieldsForModel,
  pathsRefusedOnceSet,
} from '#/hooks/immutableFields/registry';
import { childRelations } from '#/hooks/softDeleteCascade/childRelations';
import {
  CLOSE_ON_PARENT_DELETE,
  isClosedOnParentDelete,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { isRevivableModel, reviveGraphCycle } from '#/hooks/softDeleteCascade/reviveGraph';

const optionalForeignKey = (model: string, fromFields: readonly string[]): boolean => {
  return fromFields.every((name) => fieldOf(prismaMap, model, name)?.isRequired !== true);
};

export const hardDeleteOnTombstoneViolations = (
  models: readonly string[] = HARD_DELETE_ON_TOMBSTONE,
): string[] => {
  const listed = new Set(models);
  const violations: string[] = [];

  for (const model of models) {
    if (!isModelName(model)) {
      violations.push(
        `${model} is listed in HARD_DELETE_ON_TOMBSTONE but is not a model in the schema.`,
      );
      continue;
    }

    if (hasDeletedAt(model))
      violations.push(
        `${model} is hard-deleted with its parent but has a deletedAt column; it could be revived without the parent it died with. Drop the column or remove it from HARD_DELETE_ON_TOMBSTONE.`,
      );

    if (SOFT_DELETE_MODEL_SET.has(model))
      violations.push(
        `${model} is registered as both hard-delete-on-tombstone and soft-delete; the cascade would call deleteMany and preventHardDelete would refuse it.`,
      );

    for (const child of childRelations(model)) {
      if (listed.has(child.model)) continue;
      if (optionalForeignKey(child.model, child.fromFields)) continue;
      violations.push(
        `${child.model}.${child.fromFields.join('+')} is a required reference to ${model}, which is hard-deleted with its parent, but ${child.model} is not. It would be destroyed by the database below every policy here — list it in HARD_DELETE_ON_TOMBSTONE or exempt the relation in CASCADE_EXEMPT.`,
      );
    }
  }

  return violations;
};

export const skipReviveViolations = (models: readonly string[] = SKIP_REVIVE): string[] =>
  models.flatMap((model) => {
    if (!isModelName(model))
      return [`${model} is listed in SKIP_REVIVE but is not a model in the schema.`];
    if (isHardDeletedOnTombstone(model))
      return [
        `${model} is listed in both SKIP_REVIVE and HARD_DELETE_ON_TOMBSTONE; a hard-deleted row has nothing to skip.`,
      ];
    if (!hasDeletedAt(model))
      return [
        `${model} is listed in SKIP_REVIVE but has no deletedAt column; it is never tombstoned, so there is no revive to skip.`,
      ];
    return [];
  });

export const closeOnParentDeleteViolations = (
  models: readonly string[] = Object.keys(CLOSE_ON_PARENT_DELETE),
): string[] =>
  models.flatMap((model) => {
    if (!isModelName(model))
      return [`${model} is listed in CLOSE_ON_PARENT_DELETE but is not a model in the schema.`];
    return modelNames
      .filter((parent) => childRelations(parent).some((child) => child.model === model))
      .filter((parent) => !SOFT_DELETE_MODEL_SET.has(parent))
      .map(
        (parent) =>
          `${model} is closed on its parent's delete and kept as the record, but its parent ${parent} can be hard-deleted and would take it along. Make ${parent} soft-delete, or point at it with a true-polymorphic pair (model + id, as RuleReference does) instead of a foreign key.`,
      );
  });

export const singletonOnReviveViolations = (
  registry: Record<string, SingletonOnReviveRule | undefined> = SINGLETON_ON_REVIVE,
): string[] => {
  const violations: string[] = [];

  for (const [model, rule] of Object.entries(registry)) {
    if (!rule) continue;
    if (!isModelName(model)) {
      violations.push(
        `${model} is listed in SINGLETON_ON_REVIVE but is not a model in the schema.`,
      );
      continue;
    }
    if (!hasDeletedAt(model)) {
      violations.push(
        `${model} is listed in SINGLETON_ON_REVIVE but has no deletedAt column; it is never revived by the cascade.`,
      );
      continue;
    }
    if (!isRevivableModel(model)) {
      violations.push(
        `${model} is listed in SINGLETON_ON_REVIVE but is never revived (listed in HARD_DELETE_ON_TOMBSTONE, SKIP_REVIVE, or CLOSE_ON_PARENT_DELETE).`,
      );
      continue;
    }

    const idField = fieldOf(prismaMap, model, 'id');
    if (!idField || !isScalarField(idField)) {
      violations.push(
        `${model} is listed in SINGLETON_ON_REVIVE but has no scalar id column for per-row demotion.`,
      );
    }

    if (!rule.scopeFields.length) {
      violations.push(`${model} has a SINGLETON_ON_REVIVE rule with no scopeFields.`);
    }
    for (const scopeField of rule.scopeFields) {
      const def = fieldOf(prismaMap, model, scopeField);
      if (!def || !hasColumn(def)) {
        violations.push(
          `${model}.${scopeField} in SINGLETON_ON_REVIVE.scopeFields is not a column field on ${model}.`,
        );
      }
    }

    const singletonDef = fieldOf(prismaMap, model, rule.singletonField);
    if (!singletonDef || !hasColumn(singletonDef)) {
      violations.push(
        `${model}.${rule.singletonField} in SINGLETON_ON_REVIVE.singletonField is not a column field on ${model}.`,
      );
    } else if (
      immutableFieldsForModel(model).includes(rule.singletonField) ||
      fieldsRefusedAfterCreate(model).includes(rule.singletonField) ||
      pathsRefusedOnceSet(model).includes(rule.singletonField)
    ) {
      violations.push(
        `${model}.${rule.singletonField} in SINGLETON_ON_REVIVE.singletonField is immutable or refused after create or once set, and cannot be demoted on revive.`,
      );
    }

    if (Object.is(rule.singletonValue, rule.demotedValue)) {
      violations.push(
        `${model}.${rule.singletonField} in SINGLETON_ON_REVIVE has identical singletonValue and demotedValue.`,
      );
    }
  }

  return violations;
};

export const reviveGraphCycleViolations = (): string[] => {
  const cycle = reviveGraphCycle();
  return cycle
    ? [
        `Revivable soft-delete cascade graph contains a cycle (${cycle.join(' -> ')}); exempt the non-owning edge in CASCADE_EXEMPT so topological revival is acyclic.`,
      ]
    : [];
};

export const unclassifiedChildViolations = (
  parents: readonly string[] = SOFT_DELETE_MODELS,
): string[] =>
  parents.flatMap((parent) =>
    childRelations(parent)
      .filter(
        (child) =>
          !child.hasDeletedAt &&
          !isHardDeletedOnTombstone(child.model) &&
          !isClosedOnParentDelete(child.model),
      )
      .map(
        (child) =>
          `${child.model}.${child.fromFields.join('+')} belongs to ${parent}, which is soft-deleted, but ${child.model} has no deletedAt and is in neither HARD_DELETE_ON_TOMBSTONE nor CLOSE_ON_PARENT_DELETE: tombstoning ${parent} would leave it not-deleted under a deleted parent. Give it deletedAt, list it in one of those, or exempt the relation in CASCADE_EXEMPT.`,
      ),
  );

export const validateDeleteBehavior = () => {
  const violations = [
    ...hardDeleteOnTombstoneViolations(),
    ...skipReviveViolations(),
    ...closeOnParentDeleteViolations(),
    ...singletonOnReviveViolations(),
    ...reviveGraphCycleViolations(),
  ];
  if (violations.length)
    throw new Error(
      `[softDeleteCascade] delete behavior is inconsistent:\n  ${violations.join('\n  ')}`,
    );
};
