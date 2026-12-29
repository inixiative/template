/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import {
  type Decoration,
  describeFieldPath,
  type LensLoopOption,
  type LensValueOption,
  type LensView,
  viewRoot,
} from '@inixiative/rules-builder';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';

export type LensFieldRow =
  | { type: 'value'; value: LensValueOption }
  | { type: 'array'; array: LensLoopOption };

export type LensFieldPickerProps<T extends LensFieldRow> = {
  view: LensView;
  at?: string;
  labels?: Decoration['labels'];
  rows: readonly T[];
  onPick: (row: T) => void;
  placeholder?: string;
  ariaLabel?: string;
};

export const LensFieldPicker = <T extends LensFieldRow>({
  view,
  at,
  labels,
  rows,
  onPick,
  placeholder = 'Insert variable',
  ariaLabel = 'Insert variable',
}: LensFieldPickerProps<T>) => {
  const root = viewRoot(view);
  const available = new Map<string, T>();
  const options = rows.flatMap((row) => {
    const item = row.type === 'array' ? row.array : row.value;
    const path = at ? `${at}.${item.path}` : item.path;
    const field = describeFieldPath(root, path, labels);
    if (!field) return [];
    available.set(path, row);
    return [{ value: path, label: field.labels.join(' → ') }];
  });

  const choose = (path: string) => {
    const row = available.get(path);
    if (row) onPick(row);
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      <SearchableSelect
        aria-label={ariaLabel}
        placeholder={at ? describeFieldPath(root, at, labels)?.labels.join(' → ') : placeholder}
        value=""
        options={options}
        onChange={choose}
      />
    </div>
  );
};
