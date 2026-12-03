/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decode } from 'he';

export const decodeHtmlEntities = (text: string): string => decode(text);
