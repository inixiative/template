import type { Condition } from '@inixiative/json-rules';
import {
  fkColumnsHeldOnAxis,
  type ModelName,
  type PolymorphicAxis,
  type PolymorphicValue,
  PolymorphismRegistry,
  partyFkColumns,
  toModelName,
} from '@template/db';
import { fieldIs, fieldIsEmpty, fieldIsNotEmpty } from '@template/shared/rules';

// why: a hard-deleted source (Flow, WebhookSubscription) nulls its SetNull FK; the plain id still names it.
const requiredForeignKey = (
  model: ModelName,
  axis: PolymorphicAxis,
  typeValue: PolymorphicValue,
  fk: string,
): Condition => {
  const error = `${model} with ${axis.field}=${typeValue} requires ${fk}`;
  const present = fieldIsNotEmpty(fk);
  return axis.dualPolymorphismId
    ? {
        any: [present, fieldIsNotEmpty(axis.dualPolymorphismId)],
        error,
      }
    : { ...present, error };
};

const buildAxisRule = (model: ModelName, axis: PolymorphicAxis): Condition => {
  const allFks = partyFkColumns(axis);
  const typeValues = Object.keys(axis.fkMap) as PolymorphicValue[];

  const branches = typeValues.map((typeValue) => {
    const requiredFks = axis.fkMap[typeValue] ?? [];
    const heldFks = fkColumnsHeldOnAxis(model, axis, typeValue);
    const forbiddenFks = allFks.filter((fk: string) => !heldFks.includes(fk));

    const conditions: Condition[] = [
      fieldIs(axis.field, typeValue),
      ...requiredFks.map((fk) => requiredForeignKey(model, axis, typeValue, fk)),
      ...forbiddenFks.map((fk) => ({
        ...fieldIsEmpty(fk),
        error: `${model} with ${axis.field}=${typeValue} cannot have ${fk}`,
      })),
    ];

    return { all: conditions };
  });

  if (axis.nullable) {
    branches.push({
      all: [
        fieldIsEmpty(axis.field),
        ...allFks.map((fk) => ({
          ...fieldIsEmpty(fk),
          error: `${model} with ${axis.field}=null cannot have ${fk}`,
        })),
      ],
    });
  }

  return {
    any: branches,
    error: `Invalid ${axis.field} value on ${model}`,
  };
};

export const polymorphismRules: Partial<Record<ModelName, Condition>> = {};

for (const [model, config] of Object.entries(PolymorphismRegistry)) {
  if (!config) continue;
  const modelName = toModelName(model);
  const rules = config.axes.map((axis) => buildAxisRule(modelName, axis));
  if (rules.length === 1) polymorphismRules[modelName] = rules[0];
  else if (rules.length > 1) polymorphismRules[modelName] = { all: rules };
}
