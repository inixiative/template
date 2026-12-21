/**
 * @atlas
 * @kind utils
 * @partOf primitive:requestContext
 * @uses none
 */
import type { Context, Input } from 'hono';
import type { InputToDataByTarget, ValidationTargets } from 'hono/types';
import { makeError } from '#/lib/errors';
import { type BracketQueryRecord, isBracketQueryRecord } from '#/lib/utils/parseBracketQuery';
import type { AppEnv } from '#/types/appEnv';

type EmptyInputOut = Record<never, never>;

type ContextOut<C extends Context<AppEnv, string, Input>> =
  C extends Context<AppEnv, string, infer I>
    ? I extends { out: infer O }
      ? O extends Input['out']
        ? O
        : EmptyInputOut
      : EmptyInputOut
    : EmptyInputOut;

export type ValidatedContext<TTarget extends keyof ValidationTargets, TData = unknown> = Context<
  AppEnv,
  string,
  Input & { out: Record<TTarget, TData> }
>;

export function validatedBody<C extends ValidatedContext<'json', unknown>>(
  c: C,
): InputToDataByTarget<ContextOut<C>, 'json'>;
export function validatedBody<T = Record<string, unknown>>(c: Context<AppEnv>): T;
export function validatedBody<T = Record<string, unknown>>(c: Context<AppEnv>): T {
  return c.req.valid('json' as never) as T;
}

export function validatedQuery<C extends ValidatedContext<'query', unknown>>(
  c: C,
): InputToDataByTarget<ContextOut<C>, 'query'>;
export function validatedQuery<T = Record<string, unknown>>(c: Context<AppEnv>): T;
export function validatedQuery<T = Record<string, unknown>>(c: Context<AppEnv>): T {
  return c.req.valid('query' as never) as T;
}

// Post-auth reader for `searchFields`: rejects any malformed bracket syntax recorded for
// `searchFields` and rejects non-record root values (`?searchFields[@]=foo`) with HTTP 400
// instead of failing open or rejecting pre-auth in `prepareRequestMiddleware`.
export const searchFieldsFromContext = (c: Context<AppEnv>): BracketQueryRecord | undefined => {
  const bracketError = c.get('bracketQueryErrors').searchFields;
  if (bracketError) {
    throw makeError({ status: 400, message: bracketError });
  }
  const bracketSearchFields = c.get('bracketQuery').searchFields;
  if (bracketSearchFields !== undefined) {
    if (!isBracketQueryRecord(bracketSearchFields)) {
      throw makeError({
        status: 400,
        message: "Query parameter 'searchFields' must be an object of field filters.",
      });
    }
    return bracketSearchFields;
  }
  return validatedQuery<{ searchFields?: BracketQueryRecord }>(c).searchFields;
};
