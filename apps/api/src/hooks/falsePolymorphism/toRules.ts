import type { Condition } from '@inixiative/json-rules';
import { Operator } from '@inixiative/json-rules';
import {
  keysHeldOnAxis,
  type ModelName,
  type PolymorphicAxis,
  type PolymorphicValue,
  PolymorphismRegistry,
  sideKeyColumns,
  toModelName,
} from '@template/db';

// why: a hard-deleted source (Flow, WebhookSubscription) nulls its SetNull FK; the plain id still names it.
const requiredForeignKey = (
  model: ModelName,
  axis: PolymorphicAxis,
  typeValue: PolymorphicValue,
  fk: string,
): Condition => {
  const error = `${model} with ${axis.field}=${typeValue} requires ${fk}`;
  const present: Condition = { field: fk, operator: Operator.notEmpty, value: true };
  return axis.dualPolymorphismId
    ? {
        any: [
          present,
          { field: axis.dualPolymorphismId, operator: Operator.notEmpty, value: true },
        ],
        error,
      }
    : { ...present, error };
};

const buildAxisRule = (model: ModelName, axis: PolymorphicAxis): Condition => {
  const allFks = sideKeyColumns(axis);
  const typeValues = Object.keys(axis.fkMap) as PolymorphicValue[];

  const branches = typeValues.map((typeValue) => {
    const requiredFks = axis.fkMap[typeValue] ?? [];
    const carriedFks = keysHeldOnAxis(model, axis, typeValue);
    const forbiddenFks = allFks.filter((fk: string) => !carriedFks.includes(fk));

    const conditions: Condition[] = [
      { field: axis.field, operator: Operator.equals, value: typeValue },
      ...requiredFks.map((fk) => requiredForeignKey(model, axis, typeValue, fk)),
      ...forbiddenFks.map((fk) => ({
        field: fk,
        operator: Operator.isEmpty,
        value: true,
        error: `${model} with ${axis.field}=${typeValue} cannot have ${fk}`,
      })),
    ];

    return { all: conditions };
  });

  if (axis.nullable) {
    branches.push({
      all: [
        { field: axis.field, operator: Operator.isEmpty, value: true },
        ...allFks.map((fk) => ({
          field: fk,
          operator: Operator.isEmpty,
          value: true,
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
