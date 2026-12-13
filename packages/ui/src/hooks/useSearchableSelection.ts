/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import type {
  SearchableSelectOption,
  SearchableSelectProps,
} from '@template/ui/components/primitives/SearchableSelect';
import { castArray, isEqual } from 'lodash-es';
import { useEffect, useState } from 'react';

export const useSearchableSelection = <TValue extends string>(
  props: SearchableSelectProps<TValue>,
) => {
  const [retained, setRetained] = useState<SearchableSelectOption<TValue>[]>([]);
  const available = new Map<string, SearchableSelectOption<TValue>>();
  for (const option of retained) available.set(option.value, option);
  for (const option of props.options) available.set(option.value, option);

  const resolve = (selection: string | string[]) =>
    castArray(selection)
      .filter(Boolean)
      .flatMap((key) => available.get(key) ?? []);

  const value = props.multiple ? [...props.value] : props.value;
  const selected = resolve(value);

  // Keep only the current selection when a remote page or the controlled value changes.
  useEffect(() => {
    if (!isEqual(selected, retained)) setRetained(selected);
  }, [selected, retained]);

  const setValue = (next: string | string[]) => {
    // Keep both choices until the parent accepts or rejects the pick. The page may change with it.
    setRetained([...selected, ...resolve(next)]);
    if (props.multiple) {
      props.onChange(castArray(next) as TValue[]);
      return;
    }
    if (typeof next === 'string') props.onChange(next as TValue | '');
  };

  const label = selected.map((option) => option.label).join(', ');
  const icon = props.multiple ? undefined : selected[0]?.icon;
  return { value, setValue, label, icon };
};
