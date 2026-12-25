/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { serializeBracketQuery } from '@template/shared/bracketQuery/serializeBracketQuery';

export const bracketQueryString = (params: Record<string, unknown>): string =>
  serializeBracketQuery(params).toString();
