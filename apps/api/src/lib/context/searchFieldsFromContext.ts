/**
 * @atlas
 * @kind utils
 * @partOf primitive:requestContext
 * @uses none
 */
import type { Context } from 'hono';
import { validatedQuery } from '#/lib/context/validatedRequestData';
import { makeError } from '#/lib/errors';
import {
  type BracketQueryRecord,
  isBracketQueryRecord,
  parseBracketNotation,
} from '#/lib/utils/parseBracketNotation';
import type { AppEnv } from '#/types/appEnv';

const parsedSearchFieldsByContext = new WeakMap<Context<AppEnv>, BracketQueryRecord | undefined>();

// Post-auth reader for `searchFields`: parses `searchFields[...]` on demand after authentication
// so malformed markers (`[:]`, `[$]`), forbidden segments (`$field`, `__proto__`), and non-record
// root values (`?searchFields[@]=foo`) fail closed with HTTP 400 without leaking pre-auth errors.
export const searchFieldsFromContext = (c: Context<AppEnv>): BracketQueryRecord | undefined => {
  if (parsedSearchFieldsByContext.has(c)) {
    return parsedSearchFieldsByContext.get(c);
  }
  const bracketSearchFields = parseBracketNotation(c.req.url, 'searchFields').searchFields;
  if (bracketSearchFields !== undefined) {
    if (!isBracketQueryRecord(bracketSearchFields)) {
      throw makeError({
        status: 400,
        message: "Query parameter 'searchFields' must be an object of field filters.",
      });
    }
    parsedSearchFieldsByContext.set(c, bracketSearchFields);
    return bracketSearchFields;
  }
  const fallback = validatedQuery<{ searchFields?: BracketQueryRecord }>(c).searchFields;
  parsedSearchFieldsByContext.set(c, fallback);
  return fallback;
};
