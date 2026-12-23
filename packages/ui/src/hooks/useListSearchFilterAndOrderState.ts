/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { buildFilterQuery, type FilterState } from '@template/ui/lib/buildFilterQuery';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { omitBy } from 'es-toolkit';
import { useMemo, useState } from 'react';

export type ListSearchFilterAndOrderInitialState = {
  search?: string;
  orderBy?: Array<{ field: string; direction: 'asc' | 'desc' }>;
};

export type ListSearchFilterAndOrderState = {
  search: string;
  filters: Record<string, FilterState>;
  orderBy: Array<{ field: string; direction: 'asc' | 'desc' }>;
  setSearch: (s: string) => void;
  setFilter: (field: string, state: FilterState | null) => void;
  toggleOrderBy: (field: string) => void;
  reset: () => void;
  filterQuery: Record<string, unknown>;
};

export const useListSearchFilterAndOrderState = (
  config: ListQueryCapabilities,
  onFiltersChange?: () => void,
  initialState?: ListSearchFilterAndOrderInitialState,
): ListSearchFilterAndOrderState => {
  const [search, setSearchRaw] = useState(initialState?.search ?? '');
  const [filters, setFilters] = useState<Record<string, FilterState>>({});
  const [orderBy, setOrderByState] = useState<Array<{ field: string; direction: 'asc' | 'desc' }>>(
    initialState?.orderBy ?? config.defaultOrderBy ?? [],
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
        return omitBy(prev, (_value, key) => key === field) as Record<string, FilterState>;
      }
      return { ...prev, [field]: state };
    });
    onFiltersChange?.();
  };

  const toggleOrderBy = (field: string) => {
    setOrderByState((prev) => {
      const existing = prev.find((o) => o.field === field);
      if (!existing) return [...prev, { field, direction: 'asc' }];
      if (existing.direction === 'asc')
        return prev.map((o) => (o.field === field ? { ...o, direction: 'desc' } : o));
      return prev.filter((o) => o.field !== field);
    });
    onFiltersChange?.();
  };

  const reset = () => {
    setSearchRaw('');
    setFilters({});
    setOrderByState(config.defaultOrderBy ?? []);
    onFiltersChange?.();
  };

  const { searchableFields } = config;

  const filterQuery = useMemo(
    () => buildFilterQuery(search, searchableFields, filters, orderBy),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, searchableFields, filters, orderBy],
  );

  return {
    search,
    filters,
    orderBy,
    setSearch,
    setFilter,
    toggleOrderBy,
    reset,
    filterQuery,
  };
};
