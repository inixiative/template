/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { isValidBindingIdentifier, RESERVED_BINDING_NAMES } from '@template/email/render/authoring';
import { loopBindingCandidate } from '@template/ui/lib/email/loopBindingCandidate';

export const loopBindingFor = (field: string, taken: ReadonlySet<string>): string => {
  const candidate = loopBindingCandidate(field);
  const base =
    isValidBindingIdentifier(candidate) && !RESERVED_BINDING_NAMES.has(candidate)
      ? candidate
      : 'item';
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}${suffix}`)) suffix += 1;
  return `${base}${suffix}`;
};
