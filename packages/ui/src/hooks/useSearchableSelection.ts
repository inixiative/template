/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */

import { castArray } from '@template/shared/utils';
import type {
  SearchableSelectOption,
  SearchableSelectProps,
} from '@template/ui/components/primitives/SearchableSelect';
import { isEqual } from 'es-toolkit';
import { useEffect, useState } from 'react';

export const useSearchableSelection = <TValue extends string>(
  props: SearchableSelectProps<TValue>,
) => {
  const [retained, setRetained] = useState<SearchableSelectOption<TValue>[]>([]);
  const [pending, setPending] = useState<{
    from: string | string[];
    options: SearchableSelectOption<TValue>[];
  }>();
  const available = new Map<string, SearchableSelectOption<TValue>>();
  for (const option of retained) available.set(option.value, option);
  for (const option of pending?.options ?? []) available.set(option.value, option);
  for (const option of props.options) available.set(option.value, option);

  const resolve = (selection: string | string[]) =>
    castArray(selection)
      .filter(Boolean)
      .flatMap((key) => available.get(key) ?? []);

  const value = props.multiple ? [...props.value] : props.value;
  const selected = resolve(value);

  useEffect(() => {
    if (!isEqual(selected, retained)) setRetained(selected);
    if (pending && !isEqual(value, pending.from)) setPending(undefined);
  }, [selected, retained, value, pending]);

  const setValue = (next: string | string[]) => {
    setPending({ from: value, options: resolve(next) });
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
