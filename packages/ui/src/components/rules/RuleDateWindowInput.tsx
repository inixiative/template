/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { DateWindowControl } from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { numberFromInput } from '@template/ui/lib/numberFromInput';
import { useState } from 'react';

export type RuleDateWindowInputProps = {
  current: unknown;
  dateWindow: DateWindowControl;
};

export const RuleDateWindowInput = ({ current, dateWindow }: RuleDateWindowInputProps) => {
  const [clearingAmount, setClearingAmount] = useState(false);
  const { reference, amount, unit } = dateWindow;

  if (!dateWindow.editable || !reference || !unit)
    return (
      <>
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{JSON.stringify(current)}</code>
        <Button type="button" variant="ghost" size="sm" onClick={dateWindow.reset}>
          Reset
        </Button>
      </>
    );

  return (
    <>
      <Select
        aria-label="Relative to"
        className="w-32"
        placeholder="Pick"
        options={reference.options}
        value={reference.value ?? ''}
        onChange={reference.set}
      />
      {amount ? (
        <Input
          aria-label="Amount"
          type="number"
          min={0}
          className="w-20"
          value={clearingAmount ? '' : (amount.value ?? '')}
          onBlur={() => setClearingAmount(false)}
          onChange={(event) => {
            setClearingAmount(event.currentTarget.value === '');
            const next = numberFromInput(event.currentTarget);
            if (next !== undefined) amount.set(next);
          }}
        />
      ) : null}
      <Select
        aria-label="Unit"
        className="w-28"
        placeholder="Pick"
        options={unit.options}
        value={unit.value ?? ''}
        onChange={unit.set}
      />
    </>
  );
};
