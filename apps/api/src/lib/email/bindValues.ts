/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { RuleValue } from '@inixiative/json-rules';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';

export const bindValues = (
  names: readonly string[],
  values: Record<string, unknown>,
): Record<string, RuleValue> =>
  recordFromKeys(names, (name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`Email bind "${name}" was not supplied`);
    return values[name] as RuleValue;
  });
