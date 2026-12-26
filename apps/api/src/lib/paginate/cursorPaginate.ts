/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:routeTemplates
 */
import { andWhere } from '@inixiative/json-rules';
import { type AnyDelegate, fingerprintRawWhereLeaves } from '@template/db';
import { stableHash } from '@template/shared/utils';
import { type ValidatedContext, validatedQuery } from '#/lib/context/validatedRequestData';
import { buildCursorOrderBy } from '#/lib/paginate/buildCursorOrderBy';
import {
  type CursorPaginationQuery,
  composeScopedFindMany,
  type FindManyArgs,
  type FindManyInclude,
  type FindManyOmit,
  type FindManySelect,
  type PaginateOptions,
  type PaginateResultItem,
  type PaginationQuery,
} from '#/lib/paginate/composeScopedFindMany';
import {
  assertChainMatches,
  assertFilterMatches,
  buildKeysetWhere,
  decodeCursor,
  encodeCursor,
  hydrateCursorValues,
} from '#/lib/paginate/keysetCursor';

const DEFAULT_CURSOR_PAGE_SIZE = 100;

type CursorPaginatedResult<T> = {
  data: T[];
  pagination: { pageSize: number; hasMore: boolean; nextCursor: string | null };
};

// Keyset pagination: seeks to the last-seen position via an index range scan rather than reading
// and discarding `skip` rows, so it is O(pageSize) at any depth and stable under concurrent
// writes. No count() is issued — `hasMore` comes from fetching one row past the page.
export const cursorPaginate = async <
  T extends AnyDelegate,
  TItem = unknown,
  C extends ValidatedContext<'query', CursorPaginationQuery> = ValidatedContext<
    'query',
    CursorPaginationQuery
  >,
  const Include extends FindManyInclude<T> | undefined = FindManyInclude<T> | undefined,
  const Select extends FindManySelect<T> | undefined = FindManySelect<T> | undefined,
  const OmitOpt extends FindManyOmit<T> | undefined = FindManyOmit<T> | undefined,
>(
  c: C,
  delegate: T,
  options?: PaginateOptions<T, Include, Select, OmitOpt>,
): Promise<CursorPaginatedResult<PaginateResultItem<T, TItem, Include, Select, OmitOpt>>> => {
  const { pageSize = DEFAULT_CURSOR_PAGE_SIZE, cursor, orderBy: rawOrderBy } = validatedQuery(c);
  const {
    where,
    model,
    filterLens,
    superadmin,
    findManyOptions,
    callerOrderByOption,
    defaultOrderByOption,
  } = await composeScopedFindMany(
    c as unknown as ValidatedContext<'query', PaginationQuery>,
    options as PaginateOptions<T> | undefined,
  );

  const chain = buildCursorOrderBy({
    model,
    filterLens,
    superadmin,
    projection: findManyOptions,
    callerOrderBy: callerOrderByOption,
    defaultOrderBy: defaultOrderByOption,
    clientOrderBy: rawOrderBy,
  });

  // The token binds to the composed filter — lens narrowing, search, not-deleted scope and the caller's
  // where all included — so "same query?" is answered by the system that owns the query, not by
  // the request params.
  const filterHash = stableHash(fingerprintRawWhereLeaves({ model, where }));

  let scopedWhere = where as Record<string, unknown>;
  if (cursor) {
    const decoded = decodeCursor(cursor);
    assertChainMatches(decoded.k, chain);
    assertFilterMatches(decoded.f, filterHash);
    scopedWhere = andWhere([
      where as Record<string, unknown>,
      buildKeysetWhere(chain, hydrateCursorValues(model, chain, decoded.p)),
    ]);
  }

  const rows = (await delegate.findMany({
    ...findManyOptions,
    where: scopedWhere,
    orderBy: chain.map(([key, dir]) => ({ [key]: dir })),
    take: pageSize + 1,
  } as unknown as FindManyArgs<T>)) as TItem[];

  const hasMore = rows.length > pageSize;
  const data = hasMore ? rows.slice(0, pageSize) : rows;
  const lastRow = data[data.length - 1] as Record<string, unknown> | undefined;
  const nextCursor =
    hasMore && lastRow
      ? encodeCursor(
          chain,
          chain.map(([key]) => lastRow[key]),
          filterHash,
        )
      : null;

  return {
    data: data as PaginateResultItem<T, TItem, Include, Select, OmitOpt>[],
    pagination: { pageSize, hasMore, nextCursor },
  };
};
