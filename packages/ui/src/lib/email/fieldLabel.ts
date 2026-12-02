/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { lowerCase, upperFirst } from 'lodash-es';

const ROOT_LABELS: Record<string, string> = {
  recipient: 'Recipient',
  sender: 'Sender',
  system: 'Email',
};

export const fieldLabel = (expr: string): string => {
  const path = expr.startsWith('datetime ') ? (expr.split(/\s+/)[1] ?? expr) : expr;
  const [root = '', ...rest] = path.split('.');
  const scope = root === 'data' ? rest.shift() : root;
  const prefix = scope ? (ROOT_LABELS[scope] ?? upperFirst(lowerCase(scope))) : '';
  const words = rest.map((segment) => lowerCase(segment)).join(' ');
  const field =
    scope && words.startsWith(`${scope.toLowerCase()} `) ? words.slice(scope.length + 1) : words;
  return [prefix, field].filter(Boolean).join(' ');
};
