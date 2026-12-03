/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { PeriodUnit, RelativeUnits } from '@inixiative/json-rules';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { numberFromInputText } from '@template/ui/lib/numberFromInputText';
import { isPlainObject } from 'lodash-es';
import { useState } from 'react';

const ROLLING_UNITS = [
  'days',
  'weeks',
  'months',
  'quarters',
  'years',
  'hours',
  'minutes',
  'seconds',
] as const satisfies readonly (keyof RelativeUnits)[];
const PERIOD_UNITS = [
  'day',
  'week',
  'isoWeek',
  'month',
  'quarter',
  'year',
  'hour',
  'minute',
  'second',
] as const satisfies readonly PeriodUnit[];
const ROLLING_ANCHORS = ['ago', 'ahead'] as const;
const PERIOD_ANCHORS = ['this', 'last', 'next'] as const;

type RollingUnit = (typeof ROLLING_UNITS)[number];
type RollingDateWindow = {
  anchor: (typeof ROLLING_ANCHORS)[number];
  unit: RollingUnit;
  amount?: number;
};
type PeriodDateWindow = { anchor: (typeof PERIOD_ANCHORS)[number]; unit: PeriodUnit };
type EditableDateWindow = RollingDateWindow | PeriodDateWindow;

const ANCHOR_OPTIONS = [
  { value: 'ago', label: 'the past' },
  { value: 'ahead', label: 'the coming' },
  { value: 'this', label: 'this' },
  { value: 'last', label: 'last' },
  { value: 'next', label: 'next' },
];
const ROLLING_UNIT_OPTIONS = ROLLING_UNITS.map((unit) => ({ value: unit, label: unit }));
const PERIOD_UNIT_OPTIONS = PERIOD_UNITS.map((unit) => ({ value: unit, label: unit }));
const DEFAULT_DATE_WINDOW: RollingDateWindow = { anchor: 'ago', unit: 'days', amount: 30 };

const isRollingDateWindow = (dateWindow: EditableDateWindow): dateWindow is RollingDateWindow =>
  isOneOf(ROLLING_ANCHORS, dateWindow.anchor);

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  values.some((known) => known === value);

const editableDateWindowOf = (current: unknown): EditableDateWindow | null => {
  if (current == null) return DEFAULT_DATE_WINDOW;
  if (!isPlainObject(current)) return null;
  const entries = Object.entries(current as Record<string, unknown>);
  if (entries.length !== 1) return null;
  const [[anchor, inner]] = entries as [[string, unknown]];
  if (isOneOf(PERIOD_ANCHORS, anchor))
    return isOneOf(PERIOD_UNITS, inner) ? { anchor, unit: inner } : null;
  if (!isOneOf(ROLLING_ANCHORS, anchor) || !isPlainObject(inner)) return null;
  const units = Object.entries(inner as Record<string, unknown>);
  if (units.length !== 1) return null;
  const [[unit, amount]] = units as [[string, unknown]];
  if (!isOneOf(ROLLING_UNITS, unit) || (amount !== undefined && typeof amount !== 'number'))
    return null;
  return { anchor, unit, amount };
};

const valueOfDateWindow = (dateWindow: EditableDateWindow) =>
  isRollingDateWindow(dateWindow)
    ? { [dateWindow.anchor]: { [dateWindow.unit]: dateWindow.amount } }
    : { [dateWindow.anchor]: dateWindow.unit };

export type RuleDateWindowInputProps = {
  value: unknown;
  onChange: (value: unknown) => void;
};

export const RuleDateWindowInput = ({ value, onChange }: RuleDateWindowInputProps) => {
  const dateWindow = editableDateWindowOf(value);
  const [amountText, setAmountText] = useState(() =>
    dateWindow && isRollingDateWindow(dateWindow) ? String(dateWindow.amount ?? '') : '',
  );

  if (!dateWindow)
    return (
      <>
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{JSON.stringify(value)}</code>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange(valueOfDateWindow(DEFAULT_DATE_WINDOW))}
        >
          Reset
        </Button>
      </>
    );

  const changeAnchor = (anchor: string) => {
    if (isOneOf(PERIOD_ANCHORS, anchor))
      return onChange(
        valueOfDateWindow({
          anchor,
          unit: isRollingDateWindow(dateWindow) ? 'month' : dateWindow.unit,
        }),
      );
    if (!isOneOf(ROLLING_ANCHORS, anchor)) return;
    const rolling = isRollingDateWindow(dateWindow) ? dateWindow : DEFAULT_DATE_WINDOW;
    setAmountText(String(rolling.amount ?? ''));
    onChange(valueOfDateWindow({ ...rolling, anchor }));
  };

  return (
    <>
      <Select
        aria-label="Date window"
        className="w-32"
        options={ANCHOR_OPTIONS}
        value={dateWindow.anchor}
        onChange={changeAnchor}
      />
      {isRollingDateWindow(dateWindow) ? (
        <Input
          aria-label="Amount"
          type="number"
          min={1}
          step={1}
          className="w-20"
          value={amountText}
          onChange={(event) => {
            setAmountText(event.target.value);
            const amount = numberFromInputText(event.target.value);
            if (amount !== undefined && amount > 0 && Number.isInteger(amount))
              onChange(valueOfDateWindow({ ...dateWindow, amount }));
          }}
        />
      ) : null}
      <Select
        aria-label="Unit"
        className="w-28"
        options={isRollingDateWindow(dateWindow) ? ROLLING_UNIT_OPTIONS : PERIOD_UNIT_OPTIONS}
        value={dateWindow.unit}
        onChange={(unit) => {
          if (isRollingDateWindow(dateWindow)) {
            if (isOneOf(ROLLING_UNITS, unit)) onChange(valueOfDateWindow({ ...dateWindow, unit }));
            return;
          }
          if (isOneOf(PERIOD_UNITS, unit)) onChange(valueOfDateWindow({ ...dateWindow, unit }));
        }}
      />
    </>
  );
};
