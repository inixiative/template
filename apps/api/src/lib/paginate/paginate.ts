/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:routeTemplates
 */
import type { AnyDelegate, Args } from '@template/db';
import { type ValidatedContext, validatedQuery } from '#/lib/context/validatedRequestData';
import { buildOrderBy } from '#/lib/paginate/buildOrderBy';
import {
  composeScopedFindMany,
  type FindManyArgs,
  type FindManyInclude,
  type FindManyOmit,
  type FindManySelect,
  type PaginateOptions,
  type PaginateResultItem,
  type PaginationQuery,
} from '#/lib/paginate/composeScopedFindMany';

type PaginationResult = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type PaginatedResult<T> = {
  data: T[];
  pagination: PaginationResult;
};

export const paginate = async <
  T extends AnyDelegate,
  TItem = unknown,
  C extends ValidatedContext<'query', PaginationQuery> = ValidatedContext<'query', PaginationQuery>,
  const Include extends FindManyInclude<T> | undefined = FindManyInclude<T> | undefined,
  const Select extends FindManySelect<T> | undefined = FindManySelect<T> | undefined,
  const OmitOpt extends FindManyOmit<T> | undefined = FindManyOmit<T> | undefined,
>(
  c: C,
  delegate: T,
  options?: PaginateOptions<T, Include, Select, OmitOpt>,
): Promise<PaginatedResult<PaginateResultItem<T, TItem, Include, Select, OmitOpt>>> => {
  const { page = 1, pageSize = 20, orderBy: rawOrderBy } = validatedQuery(c);
  const { where, findManyOptions, callerOrderByOption, defaultOrderByOption } =
    await composeScopedFindMany(c, options as PaginateOptions<T> | undefined);

  const orderBy = buildOrderBy({
    callerOrderBy: callerOrderByOption,
    defaultOrderBy: defaultOrderByOption,
    clientOrderBy: rawOrderBy,
  });

  const paginatedArgs = {
    ...findManyOptions,
    where,
    orderBy,
    take: pageSize,
    skip: (page - 1) * pageSize,
  } as unknown as FindManyArgs<T>;

  const [data, total] = await Promise.all([
    delegate.findMany(paginatedArgs) as Promise<TItem[]>,
    delegate.count({ where } as Args<T, 'count'>),
  ]);

  return {
    data: data as PaginateResultItem<T, TItem, Include, Select, OmitOpt>[],
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
};
