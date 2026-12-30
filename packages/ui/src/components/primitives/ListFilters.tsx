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
  type ListFilterField,
  sourceFilterSelectOptions,
} from '@template/ui/lib/listFilterOptions';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { cn } from '@template/ui/lib/utils';
import { Children, type ReactNode } from 'react';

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
  children?: ReactNode;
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
  children,
  className,
}: ListFiltersProps) => {
  const searchFor = useDebouncedCallback(list.setSearch);
  const showSearch = Boolean(searchPlaceholder) && Boolean(list.capabilities?.canSearch);

  const enumFilters = filters.filter(({ field }) => isEnumFilterField(list.capabilities, field));
  const sourceFilters = filters.filter(({ field }) => !isEnumFilterField(list.capabilities, field));
  const activeSourceValues = sourceFilters.length > 0 ? sourceValues : undefined;
  const hasChildren = Children.toArray(children).length > 0;

  if (!showSearch && enumFilters.length === 0 && !activeSourceValues && !hasChildren) return null;

  const handleSelectChange = (field: string) => (next: string) => {
    list.setFilter(field, next ? { operator: 'equals', value: next } : null);
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      {showSearch && (
        <Input
          className="min-w-[14rem] flex-1"
          aria-label={searchLabel}
          placeholder={searchPlaceholder}
          defaultValue={list.search}
          onChange={(event) => searchFor(event.target.value)}
        />
      )}
      {enumFilters.map(({ field, label, allLabel, labels }) => (
        <Select
          key={field}
          className="w-full sm:w-auto sm:min-w-[11rem]"
          aria-label={label}
          options={enumFilterSelectOptions(list.capabilities, field, allLabel, labels)}
          value={filterStringValue(list.filters, field)}
          onChange={handleSelectChange(field)}
        />
      ))}
      {activeSourceValues && (
        <Skeleton query={{ ...activeSourceValues, staleTime: Number.POSITIVE_INFINITY }}>
          {(sources) => (
            <>
              {sourceFilters.map(({ field, label, allLabel }) => (
                <Select
                  key={field}
                  className="w-full sm:w-auto sm:min-w-[11rem]"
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
      {children}
    </div>
  );
};
