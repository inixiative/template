/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { OptionIcon } from '@template/ui/components/primitives/OptionIcon';
import { useDebouncedCallback } from '@template/ui/hooks/useDebounce';
import type { SelectOption } from '@template/ui/lib/enumOptions';
import { cn } from '@template/ui/lib/utils';
import { castArray, groupBy } from 'lodash-es';
import { startTransition, useRef, useState } from 'react';

export type SearchableSelectOption<TValue extends string = string> = SelectOption<TValue> & {
  icon?: string;
  group?: string;
};

type SingleValueProps<TValue extends string> = {
  multiple?: false;
  value: TValue | '';
  onChange: (value: TValue | '') => void;
};

type MultipleValueProps<TValue extends string> = {
  multiple: true;
  value: readonly TValue[];
  onChange: (value: TValue[]) => void;
};

export type SearchableSelectProps<TValue extends string = string> = (
  | SingleValueProps<TValue>
  | MultipleValueProps<TValue>
) & {
  options: readonly SearchableSelectOption<TValue>[];
  onSearch?: (query: string) => void;
  isLoading?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  loadingText?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
};

const matchesQuery = (option: SearchableSelectOption, query: string) => {
  const needle = query.trim().toLowerCase();
  return (
    option.label.toLowerCase().includes(needle) ||
    Boolean(option.group?.toLowerCase().includes(needle))
  );
};

const itemClassName = cn(
  'relative flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none',
  'data-[active-item]:bg-accent data-[active-item]:text-accent-foreground',
  'aria-selected:font-medium',
  'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
);

export const SearchableSelect = <TValue extends string>(props: SearchableSelectProps<TValue>) => {
  const {
    options,
    onSearch,
    isLoading = false,
    placeholder = 'Select…',
    searchPlaceholder = 'Search…',
    emptyText = 'No results found.',
    loadingText = 'Searching…',
    disabled,
    className,
    id,
    'aria-label': ariaLabel,
  } = props;
  const [query, setQuery] = useState('');
  const debouncedSearch = useDebouncedCallback((next: string) => onSearch?.(next));
  const knownOptions = useRef(new Map<string, SearchableSelectOption<TValue>>());
  for (const option of options) knownOptions.current.set(option.value, option);

  const selectedValues: readonly string[] = props.multiple
    ? props.value
    : props.value
      ? [props.value]
      : [];
  const selectedOptions = selectedValues.flatMap((value) => knownOptions.current.get(value) ?? []);
  const selectedLabel = selectedOptions.length
    ? selectedOptions.map((option) => option.label).join(', ')
    : undefined;
  const selectedIcon = props.multiple ? undefined : selectedOptions[0]?.icon;
  const visibleOptions = onSearch
    ? options
    : options.filter((option) => matchesQuery(option, query));
  const hasGroups = visibleOptions.some((option) => option.group);
  const optionsByGroup = Object.entries(groupBy(visibleOptions, (option) => option.group ?? ''));

  const updateQuery = (next: string) => {
    startTransition(() => setQuery(next));
    if (onSearch) debouncedSearch(next);
  };

  const updateValue = (next: string | string[]) => {
    if (props.multiple) {
      props.onChange(castArray(next) as TValue[]);
      return;
    }
    props.onChange((Array.isArray(next) ? (next[0] ?? '') : next) as TValue | '');
  };

  const renderItem = (option: SearchableSelectOption<TValue>) => (
    <Ariakit.SelectItem
      key={option.value}
      value={option.value}
      disabled={option.disabled}
      render={<Ariakit.ComboboxItem />}
      className={itemClassName}
    >
      {option.icon ? <OptionIcon icon={option.icon} label={option.label} /> : null}
      <span className="min-w-0 flex-1 break-words">{option.label}</span>
      {props.multiple ? <Ariakit.SelectItemCheck className="ml-auto" /> : null}
    </Ariakit.SelectItem>
  );

  const renderOptions = () => {
    if (isLoading)
      return <div className="px-2 py-1.5 text-sm text-muted-foreground">{loadingText}</div>;
    if (visibleOptions.length === 0)
      return <div className="px-2 py-1.5 text-sm text-muted-foreground">{emptyText}</div>;
    if (!hasGroups) return visibleOptions.map(renderItem);
    return optionsByGroup.map(([group, groupOptions]) => (
      <Ariakit.SelectGroup key={group} className="py-1">
        {group ? (
          <Ariakit.SelectGroupLabel className="px-2 py-1 text-xs font-semibold text-muted-foreground">
            {group}
          </Ariakit.SelectGroupLabel>
        ) : null}
        {groupOptions.map(renderItem)}
      </Ariakit.SelectGroup>
    ));
  };

  return (
    <Ariakit.ComboboxProvider resetValueOnHide setValue={updateQuery}>
      <Ariakit.SelectProvider
        value={props.multiple ? [...props.value] : props.value}
        setValue={updateValue}
      >
        <Ariakit.Select
          id={id}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-50',
            className,
          )}
        >
          <span
            className={cn(
              'flex min-w-0 items-center gap-2',
              !selectedLabel && 'text-muted-foreground',
            )}
          >
            {selectedIcon && selectedLabel ? (
              <OptionIcon icon={selectedIcon} label={selectedLabel} />
            ) : null}
            <span className="truncate">{selectedLabel ?? placeholder}</span>
          </span>
          <Ariakit.SelectArrow className="text-muted-foreground" />
        </Ariakit.Select>
        <Ariakit.SelectPopover
          unmountOnHide
          gutter={4}
          sameWidth
          className="z-50 min-w-48 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md"
        >
          <div className="border-b p-1">
            <Ariakit.Combobox
              autoSelect
              placeholder={searchPlaceholder}
              className="flex h-9 w-full rounded-sm bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Ariakit.ComboboxList className="max-h-64 overflow-y-auto p-1">
            {renderOptions()}
          </Ariakit.ComboboxList>
        </Ariakit.SelectPopover>
      </Ariakit.SelectProvider>
    </Ariakit.ComboboxProvider>
  );
};
