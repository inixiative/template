/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { FieldEntry } from '@inixiative/field-map';
import type { ModelName } from '@template/db';
import { hasBracketFieldReference, stripRelationOperators } from '@template/shared/bracketQuery';
import { some } from 'lodash-es';
import { makeError } from '#/lib/errors';
import type { OperatorFieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { isValidPathNotation } from '#/lib/prisma/pathNotation';
import { assertFieldSearchable } from '#/lib/prisma/whereClause/assertFieldSearchable';
import { type OperatorClauses, operatorClauses } from '#/lib/prisma/whereClause/operatorClauses';
import { operatorWhere } from '#/lib/prisma/whereClause/operatorWhere';
import type { SearchFieldsContext } from '#/lib/prisma/whereClause/types';
import { validateEnumValues } from '#/lib/prisma/whereClause/validateEnumValues';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

type OperatorFieldWhereInput = {
  model: ModelName | undefined;
  name: string;
  field: FieldEntry | undefined;
  capability: OperatorFieldFilterCapability | undefined;
  value: BracketQueryRecord;
  path: string;
  prefix: string;
};

export const operatorFieldWhere = (
  { model, name, field, capability, value, path, prefix }: OperatorFieldWhereInput,
  context: SearchFieldsContext,
): OperatorClauses => {
  if (!isValidPathNotation(path)) {
    throw makeError({ status: 400, message: `Invalid search field: ${path}` });
  }
  assertFieldSearchable(path, context);
  if (!some(value, (_, k) => k !== 'mode')) {
    throw makeError({
      status: 400,
      message: `Filter on '${path}' requires an operator alongside 'mode'.`,
    });
  }
  if (!model || !field) {
    if (hasBracketFieldReference(value)) {
      throw makeError({
        status: 400,
        message: `Field reference is not valid for unknown field '${path}'.`,
      });
    }
    // Unknown path under skip-bypass — pass through unchanged.
    return { fieldValue: value, clauses: [] };
  }
  const operators = operatorWhere(
    value,
    { model, name, field, path, prefix },
    capability,
    context,
  ) as BracketQueryRecord;
  if (field.kind === 'enum') {
    validateEnumValues(value, context.enumValuesAt(stripRelationOperators(path)), path, capability);
  }
  return operatorClauses(name, field, operators);
};
