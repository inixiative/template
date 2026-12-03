/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueControl } from '@inixiative/rules-builder';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';

type RangeBoundsControl = {
  current?: unknown;
  kind?: ValueControl['kind'];
  set: (value: unknown) => void;
};

const BOUNDS = [
  { index: 0, label: 'From' },
  { index: 1, label: 'To' },
] as const;

export type RuleRangeValueProps = {
  value: RangeBoundsControl;
  kind?: string;
  isDashedWhenEmpty?: boolean;
};

export const RuleRangeValue = ({
  value,
  kind = value.kind,
  isDashedWhenEmpty,
}: RuleRangeValueProps) => {
  const current: readonly unknown[] = Array.isArray(value.current) ? value.current : [];
  const setBound = (index: 0 | 1, next: unknown) => {
    const pair: unknown[] = [current[0], current[1]];
    pair[index] = next;
    value.set(pair);
  };
  return (
    <div data-slot="rule-range" className="flex items-center gap-1.5">
      {BOUNDS.map(({ index, label }) => (
        <RuleValueInput
          key={index}
          kind={kind ?? 'String'}
          value={current[index]}
          onChange={(next) => setBound(index, next)}
          isEmpty={Boolean(isDashedWhenEmpty && current[index] == null)}
          className={kind === 'DateTime' ? 'w-36' : 'w-24'}
          aria-label={label}
        />
      ))}
    </div>
  );
};
