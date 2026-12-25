/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { mapGroups } from '@template/shared/utils/mapGroups';
import { SkeletonText } from '@template/ui/components/primitives/SkeletonText';
import { useDebouncedCallback } from '@template/ui/hooks/useDebounce';
import { useSearchableSelection } from '@template/ui/hooks/useSearchableSelection';
import type { SelectOption } from '@template/ui/lib/enumOptions';
import { cn } from '@template/ui/lib/utils';
import { differenceBy } from 'es-toolkit';
import { type KeyboardEvent, type ReactNode, startTransition, useRef, useState } from 'react';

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

export type SearchableSelectValueProps<TValue extends string = string> =
  | SingleValueProps<TValue>
  | MultipleValueProps<TValue>;

export type SearchableSelectProps<TValue extends string = string> =
  SearchableSelectValueProps<TValue> & {
    options: readonly SearchableSelectOption<TValue>[] | undefined;
    selectedOptions?: readonly SearchableSelectOption<TValue>[];
    onSearch?: (query: string) => void;
    wrapList?: (list: ReactNode) => ReactNode;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    statusText?: string;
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
    selectedOptions = [],
    onSearch,
    wrapList = (list) => list,
    placeholder = 'Select…',
    searchPlaceholder = 'Search…',
    emptyText = 'No results found.',
    statusText,
    disabled,
    className,
    id,
    'aria-label': ariaLabel,
  } = props;
  const [query, setQuery] = useState('');
  const [requestedQuery, setRequestedQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const requestSearch = (next: string) => {
    setRequestedQuery(next);
    onSearch?.(next);
  };
  const debouncedSearch = useDebouncedCallback(requestSearch);
  const isSearchPending = onSearch && query !== requestedQuery;
  const selection = useSearchableSelection(props);

  const updateQuery = (next: string) => {
    startTransition(() => setQuery(next));
    if (!onSearch) return;
    if (next) return debouncedSearch(next);
    debouncedSearch.cancel();
    requestSearch(next);
  };

  const renderItem = (option: SearchableSelectOption<TValue>) => (
    <Ariakit.SelectItem
      key={option.value}
      value={option.value}
      disabled={option.disabled}
      render={<Ariakit.ComboboxItem />}
      className={itemClassName}
    >
      {option.icon ? <span aria-hidden>{option.icon}</span> : null}
      <span className="min-w-0 flex-1 break-words">{option.label}</span>
      {props.multiple ? <Ariakit.SelectItemCheck className="ml-auto" /> : null}
    </Ariakit.SelectItem>
  );

  const matchingOptions = onSearch
    ? options
    : options?.filter((option) => matchesQuery(option, query));
  const visibleOptions = isSearchPending ? undefined : matchingOptions;
  const unlistedOptions = query
    ? []
    : differenceBy(selectedOptions, options ?? [], (option) => option.value);

  // why: any key press stops Ariakit highlighting the first result until the text changes
  const ignoreEnterWithoutHighlight = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    if (event.currentTarget.getAttribute('aria-activedescendant')) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const renderOptions = () => {
    if (!visibleOptions)
      return [0, 1, 2].map((widthIndex) => (
        <div key={widthIndex} className="px-2 py-1.5 text-sm">
          <SkeletonText widthIndex={widthIndex} />
        </div>
      ));
    if (visibleOptions.length === 0)
      return (
        <div className="px-2 py-1.5 text-sm text-muted-foreground">{statusText ?? emptyText}</div>
      );
    if (!visibleOptions.some((option) => option.group)) return visibleOptions.map(renderItem);
    return mapGroups(
      visibleOptions,
      (option) => option.group ?? '',
      (groupOptions, group) => (
        <Ariakit.SelectGroup key={group} className="py-1">
          {group ? (
            <Ariakit.SelectGroupLabel className="px-2 py-1 text-xs font-semibold text-muted-foreground">
              {group}
            </Ariakit.SelectGroupLabel>
          ) : null}
          {groupOptions.map(renderItem)}
        </Ariakit.SelectGroup>
      ),
    );
  };

  return (
    <Ariakit.ComboboxProvider resetValueOnHide setValue={updateQuery}>
      <Ariakit.SelectProvider value={selection.value} setValue={selection.setValue}>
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
              !selection.label && 'text-muted-foreground',
            )}
          >
            {selection.icon ? <span aria-hidden>{selection.icon}</span> : null}
            <span className="truncate">{selection.label || placeholder}</span>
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
              ref={searchRef}
              autoSelect
              onKeyDownCapture={ignoreEnterWithoutHighlight}
              placeholder={searchPlaceholder}
              className="flex h-9 w-full rounded-sm bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Ariakit.ComboboxList onClick={() => searchRef.current?.focus()}>
            {unlistedOptions.length > 0 ? (
              <Ariakit.ComboboxList
                aria-label="Selected"
                className="max-h-32 overflow-y-auto border-b p-1"
              >
                {unlistedOptions.map(renderItem)}
              </Ariakit.ComboboxList>
            ) : null}
            {wrapList(
              <>
                <Ariakit.ComboboxList className="max-h-64 overflow-y-auto p-1">
                  {renderOptions()}
                </Ariakit.ComboboxList>
                {statusText && visibleOptions?.length ? (
                  <div className="border-t px-3 py-2 text-xs text-muted-foreground">
                    {statusText}
                  </div>
                ) : null}
              </>,
            )}
          </Ariakit.ComboboxList>
        </Ariakit.SelectPopover>
      </Ariakit.SelectProvider>
    </Ariakit.ComboboxProvider>
  );
};
