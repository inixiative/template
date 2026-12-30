/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import type { OrderByItem } from '@template/shared/orderBy';
import type { TableSortProps } from '@template/ui/components/primitives/Table';
import { buildFilterQuery, type FilterState } from '@template/ui/lib/buildFilterQuery';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { omit } from 'es-toolkit';
import { useMemo, useState } from 'react';

export type ListSearchFilterAndOrderInitialState = {
  search?: string;
  orderBy?: OrderByItem[];
};

export type ListSearchFilterAndOrderState = {
  search: string;
  filters: Record<string, FilterState>;
  hasFilters: boolean;
  orderBy: OrderByItem[];
  sort: TableSortProps;
  setSearch: (s: string) => void;
  setFilter: (field: string, state: FilterState | null) => void;
  toggleOrderBy: (field: string) => void;
  reset: () => void;
  filterQuery: Record<string, unknown>;
};

export const useListSearchFilterAndOrderState = (
  config?: ListQueryCapabilities,
  onFiltersChange?: () => void,
  initialState?: ListSearchFilterAndOrderInitialState,
): ListSearchFilterAndOrderState => {
  const [search, setSearchRaw] = useState(initialState?.search ?? '');
  const [filters, setFilters] = useState<Record<string, FilterState>>({});
  const [orderBy, setOrderByState] = useState<OrderByItem[]>(
    initialState?.orderBy ?? config?.defaultOrderBy ?? [],
  );

  const setSearch = (s: string) => {
    setSearchRaw(s);
    onFiltersChange?.();
  };

  const setFilter = (field: string, state: FilterState | null) => {
    setFilters((prev) => {
      // Clearing a filter is `null` (or an empty `in` list); a present scalar value stays even
      // when it is `false`/`0`/`null`, which are real filters (`null` = match IS NULL).
      if (!state || (Array.isArray(state.value) && state.value.length === 0)) {
        return omit(prev, [field]);
      }
      return { ...prev, [field]: state };
    });
    onFiltersChange?.();
  };

  const toggleOrderBy = (field: string) => {
    setOrderByState((prev) => {
      const current = prev[0];
      if (!current || current.field !== field) return [{ field, direction: 'asc' }];
      if (current.direction === 'asc') return [{ field, direction: 'desc' }];
      return [];
    });
    onFiltersChange?.();
  };

  const reset = () => {
    setSearchRaw('');
    setFilters({});
    setOrderByState(config?.defaultOrderBy ?? []);
    onFiltersChange?.();
  };

  const searchableFields = config?.searchableFields;

  const filterQuery = useMemo(
    () => buildFilterQuery(search, searchableFields ?? [], filters, orderBy),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, searchableFields, filters, orderBy],
  );

  const sort: TableSortProps = useMemo(
    () => ({ orderBy, onToggle: toggleOrderBy }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orderBy],
  );

  const hasFilters = Boolean(search) || Object.keys(filters).length > 0;

  return {
    search,
    filters,
    hasFilters,
    orderBy,
    sort,
    setSearch,
    setFilter,
    toggleOrderBy,
    reset,
    filterQuery,
  };
};
