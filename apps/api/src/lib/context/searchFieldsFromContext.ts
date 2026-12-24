/**
 * @atlas
 * @kind utils
 * @partOf primitive:requestContext
 * @uses none
 */
import type { Context } from 'hono';
import { makeError } from '#/lib/errors';
import {
  type BracketQueryRecord,
  isBracketQueryRecord,
  parseBracketNotation,
} from '#/lib/utils/parseBracketNotation';
import type { AppEnv } from '#/types/appEnv';

export const searchFieldsFromContext = (c: Context<AppEnv>): BracketQueryRecord | undefined => {
  const bracketSearchFields = parseBracketNotation(c.req.url, 'searchFields').searchFields;
  if (bracketSearchFields === undefined) return undefined;
  if (!isBracketQueryRecord(bracketSearchFields)) {
    throw makeError({
      status: 400,
      message: "Query parameter 'searchFields' must be an object of field filters.",
    });
  }
  return bracketSearchFields;
};
