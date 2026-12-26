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
import { Button } from '@template/ui/components/primitives/Button';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';
import { lensFieldPicker } from '@template/ui/components/rules/LensFieldPicker.localization';
import { useLocalization } from '@template/ui/hooks/useLocalization';

type LensFieldRow =
  | { type: 'value'; value: LensValueOption }
  | { type: 'loop'; loop: LensLoopOption };

type LensFieldPickerProps<T extends LensFieldRow> = {
  view: LensView;
  at?: string;
  labels?: Decoration['labels'];
  rows: readonly T[];
  onPick: (row: T) => void;
  onBack: () => void;
};

export const LensFieldPicker = <T extends LensFieldRow>({
  view,
  at,
  labels,
  rows,
  onPick,
  onBack,
}: LensFieldPickerProps<T>) => {
  const copy = useLocalization(lensFieldPicker);
  const root = viewRoot(view);
  const available = new Map<string, T>();
  const options = rows.flatMap((row) => {
    const item = row.type === 'loop' ? row.loop : row.value;
    const path = at ? `${at}.${item.path}` : item.path;
    const field = describeFieldPath(root, path, labels);
    if (!field) return [];
    available.set(path, row);
    const label = field.labels.join(' → ');
    return [{ value: path, label: row.type === 'loop' ? `${label} ›` : label }];
  });
  const choose = (path: string) => {
    const row = available.get(path);
    if (row) onPick(row);
  };
  return (
    <div className="flex min-w-0 items-center gap-2">
      {at ? (
        <Button type="button" variant="outline" onClick={onBack}>
          {copy.back}
        </Button>
      ) : null}
      <SearchableSelect
        aria-label={copy.insert}
        placeholder={at ? describeFieldPath(root, at, labels)?.labels.join(' → ') : copy.insert}
        value=""
        options={options}
        onChange={choose}
      />
    </div>
  );
};
