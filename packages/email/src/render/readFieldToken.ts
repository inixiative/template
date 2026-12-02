/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { datetimeTokenAt } from '@template/email/render/conditionParser/datetimeTokenAt';
import { DATETIME, TOKEN_PATTERN } from '@template/email/render/conditionParser/grammar';

export type FieldToken = { expr: string; length: number };

const PLAIN = new RegExp(TOKEN_PATTERN.source, 'y');

export const readFieldToken = (source: string, at = 0): FieldToken | null => {
  if (!source.startsWith('{{', at)) return null;
  if (source.startsWith(DATETIME, at)) {
    const token = datetimeTokenAt(source, at);
    if (!token || token.errors?.length || token.target?.kind !== 'path') return null;
    if (!token.target.path.includes('.')) return null;
    return { expr: token.raw.slice(2, -2), length: token.end - token.start };
  }
  PLAIN.lastIndex = at;
  const plain = PLAIN.exec(source);
  return plain?.[2] ? { expr: plain[0].slice(2, -2), length: plain[0].length } : null;
};
