/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:routeTemplates
 */
import {
  andWhere,
  bindLens,
  getLensRoot,
  listLensBindings,
  type RuleValue,
} from '@inixiative/json-rules';
import type { AnyDelegate, Args, Result } from '@template/db';
import { isSuperadmin } from '#/lib/context/isSuperadmin';
import { searchFieldsFromContext } from '#/lib/context/searchFieldsFromContext';
import { type ValidatedContext, validatedQuery } from '#/lib/context/validatedRequestData';
import { makeError } from '#/lib/errors';
import { applyFilterLensWheresToPrismaWhere } from '#/lib/prisma/applyFilterLensWheresToPrismaWhere';
import { searchToPrismaWhere } from '#/lib/prisma/searchToPrismaWhere';
import type { BracketQueryRecord } from '#/lib/utils/parseBracketNotation';

export type PaginationQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  searchFields?: BracketQueryRecord;
  orderBy?: string[];
};

export type CursorPaginationQuery = {
  pageSize?: number;
  cursor?: string;
  search?: string;
  searchFields?: BracketQueryRecord;
  orderBy?: string[];
};

export type FindManyArgs<T extends AnyDelegate> = Args<T, 'findMany'> & object;
export type FindManyWhere<T extends AnyDelegate> =
  FindManyArgs<T> extends { where?: infer W } ? W : never;
export type FindManyOrderBy<T extends AnyDelegate> =
  FindManyArgs<T> extends { orderBy?: infer O } ? O : never;
export type FindManyInclude<T extends AnyDelegate> =
  FindManyArgs<T> extends { include?: infer I } ? I : never;
export type FindManyOmit<T extends AnyDelegate> =
  FindManyArgs<T> extends { omit?: infer O } ? O : never;
export type FindManySelect<T extends AnyDelegate> =
  FindManyArgs<T> extends { select?: infer S } ? S : never;
export type FindManyCursor<T extends AnyDelegate> =
  FindManyArgs<T> extends { cursor?: infer C } ? C : never;
export type FindManyDistinct<T extends AnyDelegate> =
  FindManyArgs<T> extends { distinct?: infer D } ? D : never;

export type PaginateOptions<
  T extends AnyDelegate,
  Include extends FindManyInclude<T> | undefined = FindManyInclude<T> | undefined,
  Select extends FindManySelect<T> | undefined = FindManySelect<T> | undefined,
  OmitOpt extends FindManyOmit<T> | undefined = FindManyOmit<T> | undefined,
> = {
  orNullFields?: string[];
  bindings?: Record<string, RuleValue>;
  where?: FindManyWhere<T>;
  orderBy?: FindManyOrderBy<T>;
  defaultOrderBy?: FindManyOrderBy<T>;
  include?: Include;
  omit?: OmitOpt;
  select?: Select;
  cursor?: FindManyCursor<T>;
  distinct?: FindManyDistinct<T>;
};

export type PaginateResultItem<
  T extends AnyDelegate,
  TItem,
  Include,
  Select,
  OmitOpt,
> = unknown extends TItem
  ? Result<
      T,
      ([Include] extends [undefined]
        ? unknown
        : FindManyInclude<T> extends Include
          ? unknown
          : { include: Include }) &
        ([Select] extends [undefined]
          ? unknown
          : FindManySelect<T> extends Select
            ? unknown
            : { select: Select }) &
        ([OmitOpt] extends [undefined]
          ? unknown
          : FindManyOmit<T> extends OmitOpt
            ? unknown
            : { omit: OmitOpt }),
      'findMany'
    >[number]
  : TItem;

// Everything up to the terminal findMany is shared by offset and cursor mode: lens binding
// resolution, search composition, authorization narrowing and not-deleted scope. Only the tail differs.
export const composeScopedFindMany = async <T extends AnyDelegate>(
  c: ValidatedContext<'query', PaginationQuery>,
  options?: PaginateOptions<T>,
) => {
  const query = validatedQuery(c);
  const { search } = query;
  const {
    orderBy: callerOrderByOption,
    defaultOrderBy: defaultOrderByOption,
    orNullFields,
    bindings,
    ...findManyOptions
  } = (options ?? {}) as PaginateOptions<T>;

  const searchFields = searchFieldsFromContext(c);

  const declaredLens = c.get('filterLens');
  if (!declaredLens) {
    throw makeError({
      status: 500,
      message: 'paginate: route must declare a filterLens (readRoute({ filterLens: … })).',
    });
  }
  const required = listLensBindings(declaredLens);
  const missing = required.filter((name) => bindings?.[name] === undefined);
  if (missing.length) {
    throw makeError({
      status: 500,
      message: `paginate: lens requires bindings not provided: ${missing.join(', ')}`,
    });
  }
  const filterLens =
    required.length || bindings ? bindLens(declaredLens, bindings ?? {}) : declaredLens;
  const superadmin = isSuperadmin(c);

  const model = getLensRoot(filterLens).model;
  const baseWhere = (findManyOptions.where ?? {}) as Record<string, unknown>;

  // Lens relation wheres are authorization scope — they apply on superadmin endpoints too.
  const composed = await applyFilterLensWheresToPrismaWhere(
    filterLens,
    andWhere([
      baseWhere,
      searchToPrismaWhere({
        filterLens,
        search,
        searchFields,
        allowAnyField: superadmin,
        orNullFields,
      }),
    ]),
  );
  const where = composed as FindManyWhere<T>;

  return {
    where,
    model,
    filterLens,
    superadmin,
    findManyOptions,
    callerOrderByOption,
    defaultOrderByOption,
  };
};
