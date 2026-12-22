/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { own } from '@inixiative/field-map';
import { isBracketFieldReference } from '@template/shared/bracketQuery';
import { castArray, flatMap, pickBy } from 'lodash-es';
import { makeError } from '#/lib/errors';
import type { OperatorFieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { type BracketQueryValue, isBracketQueryRecord } from '#/lib/utils/parseBracketNotation';

export const validateEnumValues = (
  value: BracketQueryValue,
  allowed: readonly string[] | undefined,
  fieldPath: string,
  capability?: OperatorFieldFilterCapability,
): void => {
  if (!allowed) return;
  const candidates =
    isBracketQueryRecord(value) && capability
      ? flatMap(
          pickBy(value, (_, op) => own(capability.operators, op)?.valueKind === 'field'),
          castArray,
        )
      : [value];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || isBracketFieldReference(candidate))
      continue;
    if (!allowed.includes(String(candidate))) {
      throw makeError({
        status: 400,
        message: `Value '${String(candidate)}' is not valid for field '${fieldPath}'. Valid: ${allowed.join(', ')}.`,
      });
    }
  }
};
