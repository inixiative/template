/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { canGuardToken } from '@template/email/render/canGuardToken';
import { ELSE, END, IF } from '@template/email/render/conditionParser/grammar';
import { isGuardFallbackText } from '@template/email/render/isGuardFallbackText';
import { presenceRule } from '@template/email/render/presenceRule';

export const tokenGuardedByPresenceCheck = (path: string, fallback = ''): string => {
  if (!canGuardToken(path)) throw new Error(`{{${path}}} cannot carry a fallback`);
  if (fallback !== '' && !isGuardFallbackText(fallback)) {
    throw new Error(`"${fallback}" is not plain fallback text`);
  }
  return `${IF}${JSON.stringify(presenceRule(path))}}}{{${path}}}${ELSE}${fallback}${END}`;
};
