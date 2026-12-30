/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { SourceValues } from '@template/sdk';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useDebouncedCallback } from '@template/ui/hooks/useDebounce';
import type { ListSearchFilterAndOrderState } from '@template/ui/hooks/useListSearchFilterAndOrderState';
import type { QuerySlot } from '@template/ui/lib/apiQueryOptions';
import {
  enumFilterSelectOptions,
  isEnumFilterField,
  sourceFilterSelectOptions,
} from '@template/ui/lib/listFilterOptions';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { cn } from '@template/ui/lib/utils';

export type ListFilterField = {
  field: string;
  label: string;
  allLabel: string;
};

export type ListFiltersListHandle = Pick<
  ListSearchFilterAndOrderState,
  'search' | 'filters' | 'setSearch' | 'setFilter'
> & {
  capabilities?: ListQueryCapabilities;
};

export type ListFiltersProps = {
  list: ListFiltersListHandle;
  sourceValues?: QuerySlot<{ data: SourceValues[] }>;
  searchLabel?: string;
  searchPlaceholder?: string;
  filters?: readonly ListFilterField[];
  className?: string;
};

const filterStringValue = (
  filters: ListSearchFilterAndOrderState['filters'],
  field: string,
): string => {
  const value = filters[field]?.value;
  return typeof value === 'string' ? value : '';
};

export const ListFilters = ({
  list,
  sourceValues,
  searchLabel = 'Search',
  searchPlaceholder,
  filters = [],
  className,
}: ListFiltersProps) => {
  const searchFor = useDebouncedCallback(list.setSearch);
  const showSearch = Boolean(searchPlaceholder) && list.capabilities?.canSearch !== false;

  const enumFilters = filters.filter(({ field }) => isEnumFilterField(list.capabilities, field));
  const sourceFilters = filters.filter(({ field }) => !isEnumFilterField(list.capabilities, field));

  const handleSelectChange = (field: string) => (next: string) => {
    list.setFilter(field, next ? { operator: 'equals', value: next } : null);
  };

  return (
    <div className={cn('grid gap-3 sm:grid-cols-2 lg:grid-cols-5', className)}>
      {showSearch && (
        <Input
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
          defaultValue={list.search}
          onChange={(event) => searchFor(event.target.value)}
        />
      )}
      {enumFilters.map(({ field, label, allLabel }) => (
        <Select
          key={field}
          aria-label={label}
          options={enumFilterSelectOptions(list.capabilities, field, allLabel)}
          value={filterStringValue(list.filters, field)}
          onChange={handleSelectChange(field)}
        />
      ))}
      {sourceValues && sourceFilters.length > 0 && (
        <Skeleton query={{ ...sourceValues, staleTime: Number.POSITIVE_INFINITY }}>
          {(sources) => (
            <>
              {sourceFilters.map(({ field, label, allLabel }) => (
                <Select
                  key={field}
                  aria-label={label}
                  disabled={!sources}
                  options={sourceFilterSelectOptions(sources?.data, field, allLabel)}
                  value={filterStringValue(list.filters, field)}
                  onChange={handleSelectChange(field)}
                />
              ))}
            </>
          )}
        </Skeleton>
      )}
    </div>
  );
};
