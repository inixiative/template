/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { kebabCase } from 'lodash-es';

export const loopBindingCandidate = (field: string): string => {
  const singular = field.endsWith('s') && field.length > 1 ? field.slice(0, -1) : field;
  return kebabCase(singular);
};
