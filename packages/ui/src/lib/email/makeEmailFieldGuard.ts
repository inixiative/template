/**
 * @atlas
 * @kind constructor
 * @partOf feature:email
 * @uses none
 */
import {
  type Condition,
  type Lens,
  type LensNarrowing,
  Operator,
  validateRuleInLens,
} from '@inixiative/json-rules';

export type EmailFieldGuard = (field: string) => boolean | undefined;

export const makeEmailFieldGuard = (lens: Lens | LensNarrowing | null): EmailFieldGuard => {
  const guardable = new Map<string, boolean>();
  return (field) => {
    if (!lens) return undefined;
    if (!guardable.has(field)) {
      const rule: Condition = { field, operator: Operator.notEmpty };
      guardable.set(field, validateRuleInLens(rule, lens).errors.length === 0);
    }
    return guardable.get(field) ?? false;
  };
};
