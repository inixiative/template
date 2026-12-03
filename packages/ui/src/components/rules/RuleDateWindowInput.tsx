/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { isPlainObject } from 'lodash-es';

type RollingDirection = 'ago' | 'ahead';
type PeriodDirection = 'this' | 'last' | 'next';
type DateWindow = {
  direction: RollingDirection | PeriodDirection;
  unit: string;
  amount?: number;
};

const DIRECTION_OPTIONS = [
  { value: 'ago', label: 'the past' },
  { value: 'ahead', label: 'the coming' },
  { value: 'this', label: 'this' },
  { value: 'last', label: 'last' },
  { value: 'next', label: 'next' },
];

const ROLLING_UNIT_OPTIONS = ['days', 'weeks', 'months', 'quarters', 'years'].map((unit) => ({
  value: unit,
  label: unit,
}));

const PERIOD_UNIT_OPTIONS = ['day', 'week', 'month', 'quarter', 'year'].map((unit) => ({
  value: unit,
  label: unit,
}));

const isRolling = (direction: DateWindow['direction']): direction is RollingDirection =>
  direction === 'ago' || direction === 'ahead';

const dateWindowOf = (current: unknown): DateWindow => {
  if (!isPlainObject(current)) return { direction: 'ago', unit: 'days', amount: 30 };
  const [direction, inner] = Object.entries(current as Record<string, unknown>)[0] ?? [];
  if (direction === 'ago' || direction === 'ahead') {
    const [unit, amount] = Object.entries((inner ?? {}) as Record<string, unknown>)[0] ?? [];
    return {
      direction,
      unit: unit ?? 'days',
      amount: typeof amount === 'number' ? amount : undefined,
    };
  }
  if (direction === 'this' || direction === 'last' || direction === 'next')
    return { direction, unit: typeof inner === 'string' ? inner : 'month' };
  return { direction: 'ago', unit: 'days', amount: 30 };
};

const valueOfDateWindow = ({ direction, unit, amount }: DateWindow) =>
  isRolling(direction) ? { [direction]: { [unit]: amount ?? 1 } } : { [direction]: unit };

export type RuleDateWindowInputProps = {
  value: unknown;
  onChange: (value: unknown) => void;
};

export const RuleDateWindowInput = ({ value, onChange }: RuleDateWindowInputProps) => {
  const window = dateWindowOf(value);
  const rolling = isRolling(window.direction);
  return (
    <>
      <Select
        aria-label="Window"
        className="w-32"
        options={DIRECTION_OPTIONS}
        value={window.direction}
        onChange={(direction) => {
          const next = direction as DateWindow['direction'];
          const unit =
            isRolling(next) === rolling ? window.unit : isRolling(next) ? 'days' : 'month';
          onChange(valueOfDateWindow({ direction: next, unit, amount: window.amount ?? 30 }));
        }}
      />
      {rolling ? (
        <Input
          aria-label="Amount"
          type="number"
          min={1}
          className="w-20"
          value={window.amount ?? ''}
          onChange={(event) =>
            onChange(
              valueOfDateWindow({ ...window, amount: Number(event.target.value) || undefined }),
            )
          }
        />
      ) : null}
      <Select
        aria-label="Unit"
        className="w-28"
        options={rolling ? ROLLING_UNIT_OPTIONS : PERIOD_UNIT_OPTIONS}
        value={window.unit}
        onChange={(unit) => onChange(valueOfDateWindow({ ...window, unit }))}
      />
    </>
  );
};
