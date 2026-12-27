/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import {
  type Decoration,
  type LensLoopOption,
  type LensValueOption,
  lensScopeSurface,
  type RuleBuilderSource,
  resolve,
} from '@inixiative/rules-builder';
import { LensFieldPicker, type LensFieldRow } from '@template/ui/components/rules/LensFieldPicker';
import { kebabCase } from 'es-toolkit';
import { useMemo } from 'react';

type ValueRow = Extract<LensFieldRow, { type: 'value' }>;
type ArrayRow = Extract<LensFieldRow, { type: 'array' }>;

const arrayToBinding = (array: LensLoopOption): string => {
  const candidate = kebabCase(array.relation.modelName);
  return /^[a-z][a-z0-9-]*$/.test(candidate) ? candidate : 'item';
};

export type EmailVariablePickerProps = {
  source: RuleBuilderSource;
  decoration: Decoration;
  onInsert: (snippet: string, caretOffset?: number) => void;
};

export const EmailVariablePicker = ({ source, decoration, onInsert }: EmailVariablePickerProps) => {
  const { view, valueRows, arrayRows } = useMemo(() => {
    const resolved = resolve(source);
    const scope = lensScopeSurface(resolved.lens);
    const values = scope.values.flatMap<ValueRow>((value: LensValueOption) =>
      value.path.includes('.') ? [{ type: 'value', value }] : [],
    );
    const arrays = scope.loops.map<ArrayRow>((array) => ({ type: 'array', array }));
    return { view: resolved, valueRows: values, arrayRows: arrays };
  }, [source]);

  const pickValue = (row: ValueRow) => {
    onInsert(`{{${row.value.path}}}`);
  };

  const pickEach = (row: ArrayRow) => {
    const binding = arrayToBinding(row.array);
    const opening = `{{#each ${row.array.path} as=${binding}}}\n  `;
    onInsert(`${opening}\n{{/each}}`, opening.length);
  };

  return (
    <div className={arrayRows.length > 0 ? 'grid gap-2 sm:grid-cols-2' : undefined}>
      <LensFieldPicker
        view={view}
        labels={decoration.labels}
        rows={valueRows}
        onPick={pickValue}
        placeholder="Insert variable"
        ariaLabel="Insert variable"
      />
      {arrayRows.length > 0 ? (
        <LensFieldPicker
          view={view}
          labels={decoration.labels}
          rows={arrayRows}
          onPick={pickEach}
          placeholder="Insert each block"
          ariaLabel="Insert each block"
        />
      ) : null}
    </div>
  );
};
