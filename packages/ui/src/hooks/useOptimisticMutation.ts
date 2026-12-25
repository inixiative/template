/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryFilters, QueryKey, UseMutationOptions } from '@tanstack/react-query';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PaginateResponse } from '@template/sdk';
import { listHashOf } from '@template/ui/lib/listHashOf';
import { withTotal } from '@template/ui/lib/withTotal';

type OptimisticSnapshot = [queryKey: QueryKey, previousData: unknown];

export type OptimisticTarget<TVariables> = {
  queryKey: QueryKey;
  optimisticUpdate: (currentData: unknown, variables: TVariables) => unknown;
  reconcile?: (currentData: unknown, response: unknown, variables: TVariables) => unknown;
  invalidateOnSettled?: boolean;
};

type OptimisticTargets<TVariables> =
  | OptimisticTarget<TVariables>[]
  | ((variables: TVariables) => OptimisticTarget<TVariables>[]);

type OptimisticContext<TVariables> = {
  snapshots: OptimisticSnapshot[];
  resolvedTargets: OptimisticTarget<TVariables>[];
};

export type OptimisticListOperation = 'create' | 'update' | 'delete';

const resolveTargets = <TVariables>(
  targets: OptimisticTargets<TVariables>,
  variables: TVariables,
): OptimisticTarget<TVariables>[] => {
  return typeof targets === 'function' ? targets(variables) : targets;
};

const queriesOfSameList = (queryKey: QueryKey): QueryFilters => {
  const listHash = listHashOf(queryKey);
  return { predicate: (query) => listHashOf(query.queryKey) === listHash };
};

export const useOptimisticMutation = <TData, TError = Error, TVariables = void>(options: {
  mutationFn: (variables: TVariables) => Promise<TData>;
  targets: OptimisticTargets<TVariables>;
  mutationOptions?: Omit<
    UseMutationOptions<TData, TError, TVariables, OptimisticContext<TVariables>>,
    'mutationFn' | 'onMutate' | 'onError' | 'onSettled'
  >;
}) => {
  const queryClient = useQueryClient();
  const { mutationFn, targets } = options;
  const { onSuccess, ...mutationOptions } = options.mutationOptions ?? {};

  return useMutation<TData, TError, TVariables, OptimisticContext<TVariables>>({
    mutationFn,

    onMutate: async (variables) => {
      const resolvedTargets = resolveTargets(targets, variables);
      const snapshots: OptimisticSnapshot[] = [];

      for (const target of resolvedTargets) {
        const sameListQueries = queriesOfSameList(target.queryKey);
        await queryClient.cancelQueries(sameListQueries);
        snapshots.push(...queryClient.getQueriesData(sameListQueries));
        queryClient.setQueriesData(sameListQueries, (currentData: unknown) =>
          target.optimisticUpdate(currentData, variables),
        );
      }

      return { snapshots, resolvedTargets };
    },

    onSuccess: (response, variables, context, mutationContext) => {
      for (const target of context?.resolvedTargets ?? []) {
        const { reconcile } = target;
        if (!reconcile) continue;
        queryClient.setQueriesData(queriesOfSameList(target.queryKey), (currentData: unknown) =>
          reconcile(currentData, response, variables),
        );
      }
      return onSuccess?.(response, variables, context, mutationContext);
    },

    onError: (_error, _variables, context) => {
      for (const [queryKey, previousData] of context?.snapshots ?? []) {
        queryClient.setQueryData(queryKey, previousData);
      }
    },

    onSettled: async (_data, _error, _variables, context) => {
      for (const target of context?.resolvedTargets ?? []) {
        if (target.invalidateOnSettled === false) continue;
        await queryClient.invalidateQueries({ queryKey: target.queryKey });
      }
    },

    ...mutationOptions,
  });
};

export const OPTIMISTIC_LIST_ITEM_ID = '__optimistic__';

type ListUpdate<TItem> = (list: TItem[], isFirstPage: boolean) => TItem[];
type ListPage<TItem> = { data: TItem[]; pagination?: PaginateResponse };
type InfiniteList<TItem> = { pages: (TItem[] | ListPage<TItem>)[] };
type CachedList<TItem> = TItem[] | ListPage<TItem> | InfiniteList<TItem>;

const updatePage = <TItem>(
  page: TItem[] | ListPage<TItem>,
  update: ListUpdate<TItem>,
  isFirstPage: boolean,
) => {
  if (Array.isArray(page)) return update(page, isFirstPage);
  const data = update(page.data, isFirstPage);
  return { ...page, data, pagination: withTotal(page.pagination, data.length - page.data.length) };
};

const updateList = <TItem>(
  currentData: unknown,
  update: ListUpdate<TItem>,
  listKey?: string,
): unknown => {
  if (currentData === undefined) return undefined;
  if (listKey) {
    const cached = currentData as { data: Record<string, TItem[]> };
    const list = update(cached.data[listKey], true);
    return { ...cached, data: { ...cached.data, [listKey]: list } };
  }
  const list = currentData as CachedList<TItem>;
  if ('pages' in list) {
    const pages = list.pages.map((page, index) => updatePage(page, update, index === 0));
    return { ...list, pages };
  }
  const { pagination } = list as Partial<ListPage<TItem>>;
  return updatePage(list, update, (pagination?.page ?? 1) === 1);
};

export const createOptimisticListTarget = <
  TItem extends { id: string },
  TVariables = unknown,
  TResponse = { data: TItem },
>(options: {
  queryKey: QueryKey;
  operation: OptimisticListOperation;
  optimisticExtras?: Partial<TItem>;
  itemFromResponse?: (response: TResponse) => TItem;
  itemId?: (item: TItem) => string;
  listKey?: string;
}) => {
  const { itemId = (item) => item.id, listKey, operation, optimisticExtras, queryKey } = options;
  const itemFromResponse =
    options.itemFromResponse ?? ((response: TResponse) => (response as { data: TItem }).data);

  return {
    queryKey,
    reconcile:
      operation === 'create'
        ? (currentData: unknown, response: unknown) => {
            const created = itemFromResponse(response as TResponse);
            const replacePlaceholder = (list: TItem[]) =>
              list.flatMap((item) => {
                if (item.id !== OPTIMISTIC_LIST_ITEM_ID) return [item];
                return created ? [created] : [];
              });
            return updateList<TItem>(currentData, replacePlaceholder, listKey);
          }
        : undefined,
    optimisticUpdate: (currentData, variables) => {
      const vars = variables as Record<string, unknown>;
      const path = vars.path as Record<string, string> | undefined;
      const body = vars.body as Record<string, unknown> | undefined;
      const id = path?.id;

      const applyOperation = (list: TItem[], isFirstPage: boolean) => {
        switch (operation) {
          case 'create':
            return isFirstPage
              ? [{ ...body, ...optimisticExtras, id: OPTIMISTIC_LIST_ITEM_ID } as TItem, ...list]
              : list;
          case 'update':
            return !id
              ? list
              : list.map((item) => (itemId(item) === id ? { ...item, ...body } : item));
          case 'delete':
            return !id ? list : list.filter((item) => itemId(item) !== id);
          default:
            return list;
        }
      };
      return updateList<TItem>(currentData, applyOperation, listKey);
    },
  } satisfies OptimisticTarget<TVariables>;
};

export const createOptimisticRecordTarget = <TVariables = unknown>({
  queryKey,
}: {
  queryKey: QueryKey;
}) =>
  ({
    queryKey,
    optimisticUpdate: (currentData, variables) => {
      const cached = currentData as { data: object } | undefined;
      const { body } = variables as { body?: object };
      return cached && { ...cached, data: { ...cached.data, ...body } };
    },
  }) satisfies OptimisticTarget<TVariables>;
