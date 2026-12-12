/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { encode } from 'he';

export const encodeHtmlEntities = (text: string): string =>
  encode(text, { useNamedReferences: true });
