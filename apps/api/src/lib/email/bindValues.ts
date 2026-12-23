/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { RuleValue } from '@inixiative/json-rules';
import { keyBy, mapValues } from 'es-toolkit';

export const bindValues = (
  names: readonly string[],
  values: Record<string, unknown>,
): Record<string, RuleValue> =>
  mapValues(
    keyBy(names, (key) => key),
    (name) => {
      if (!Object.hasOwn(values, name)) throw new Error(`Email bind "${name}" was not supplied`);
      return values[name] as RuleValue;
    },
  );
