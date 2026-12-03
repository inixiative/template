/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueControl, VariableControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleRangeValue } from '@template/ui/components/rules/RuleRangeValue';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';
import { isRangeShape } from '@template/ui/lib/rules/isRangeShape';
import { relativeDateWindowChoiceKey } from '@template/ui/lib/rules/relativeDateWindowChoiceKey';
import { RELATIVE_DATE_WINDOW_CHOICES } from '@template/ui/lib/rules/relativeDateWindowChoices';
import { cn } from '@template/ui/lib/utils';
import { startTransition } from 'react';

const optionKey = (raw: unknown) => (typeof raw === 'string' ? raw : JSON.stringify(raw));

const isLeafValueControl = (value: VariableControl['value']): value is ValueControl =>
  'mode' in value;

export type RuleVariableSlotControlProps = {
  slot: VariableControl;
};

export const RuleVariableSlotControl = ({ slot }: RuleVariableSlotControlProps) => {
  const { value } = slot;
  const current = value.current;
  const label = slot.label ?? 'Value';

  if (slot.options?.length) {
    const slotOptions = slot.options;
    return (
      <RuleValueInput
        options={slotOptions.map((option) => ({
          value: optionKey(option.value),
          label: option.label,
        }))}
        value={current == null ? null : optionKey(current)}
        onChange={(next) => {
          const picked = slotOptions.find((option) => optionKey(option.value) === next);
          if (picked) startTransition(() => value.set(picked.value));
        }}
        className="w-44"
        aria-label={label}
      />
    );
  }

  if (value.shape === 'dateWindow') {
    const ago = (current as { ago?: { days?: unknown } } | undefined)?.ago;
    const currentKey = relativeDateWindowChoiceKey(current, 'open');
    const options = [
      ...RELATIVE_DATE_WINDOW_CHOICES.filter((choice) => choice.expression).map(
        ({ key, label: choiceLabel }) => ({
          value: key,
          label: choiceLabel,
        }),
      ),
      ...(currentKey === 'custom' ? [{ value: 'custom', label: 'custom window' }] : []),
      ...(currentKey === 'open' ? [{ value: 'open', label: 'pick a window' }] : []),
    ];
    const days = typeof ago?.days === 'number' ? String(ago.days) : '';
    return (
      <>
        <Select
          aria-label={slot.label ?? 'Window'}
          options={options}
          value={currentKey}
          onChange={(next) => {
            const choice = RELATIVE_DATE_WINDOW_CHOICES.find((entry) => entry.key === next);
            if (choice?.expression) startTransition(() => value.set(choice.expression));
          }}
          className="h-9 w-44"
        />
        {ago ? (
          <>
            <Input
              type="number"
              aria-label="Days"
              min={1}
              value={days}
              onChange={(event) => {
                const raw = event.target.value;
                value.set(raw === '' ? { ago: {} } : { ago: { days: Number(raw) } });
              }}
              placeholder="days"
              className={cn('h-9 w-24', days === '' && 'border-dashed')}
            />
            <span className="text-xs text-muted-foreground">days</span>
          </>
        ) : null}
      </>
    );
  }

  // why: an aggregate threshold slot carries no mode and no kind, so its kind is supplied here
  const leafControl = isLeafValueControl(value) ? value : undefined;
  if (isRangeShape(value.shape))
    return <RuleRangeValue value={value} kind={leafControl?.kind ?? 'Int'} isDashedWhenEmpty />;

  const kind = leafControl?.kind ?? 'Int';
  return (
    <RuleValueInput
      kind={kind}
      value={current}
      onChange={(next) =>
        kind === 'Boolean' ? startTransition(() => value.set(next)) : value.set(next)
      }
      placeholder="value"
      isEmpty={kind !== 'Boolean' && current == null}
      className={kind === 'Boolean' ? 'w-44' : 'w-28'}
      aria-label={label}
    />
  );
};
