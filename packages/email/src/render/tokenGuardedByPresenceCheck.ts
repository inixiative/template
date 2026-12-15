/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  ELSE,
  END,
  IF,
  RESERVED_SCOPE_ROOTS,
  TOKEN_PATTERN,
} from '@template/email/render/conditionParser/grammar';
import { presenceRule } from '@template/email/render/presenceRule';

const canGuardToken = (path: string): boolean => {
  if (path.startsWith('datetime ')) return false;
  const match = new RegExp(`^${TOKEN_PATTERN.source}$`).exec(`{{${path}}}`);
  if (!match || !path.includes('.')) return false;
  return RESERVED_SCOPE_ROOTS.has(path.split('.')[0] ?? '');
};

const isGuardFallbackText = (text: string): boolean =>
  text !== '' && text === text.trim() && !/[{}<>&]/.test(text);

export const tokenGuardedByPresenceCheck = (path: string, fallback = ''): string => {
  if (!canGuardToken(path)) throw new Error(`{{${path}}} cannot carry a fallback`);
  if (fallback !== '' && !isGuardFallbackText(fallback)) {
    throw new Error(`"${fallback}" is not plain fallback text`);
  }
  return `${IF}${JSON.stringify(presenceRule(path))}}}{{${path}}}${ELSE}${fallback}${END}`;
};
