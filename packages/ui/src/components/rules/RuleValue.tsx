/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleFieldSelect } from '@template/ui/components/rules/RuleFieldSelect';
import { RuleValueInput } from '@template/ui/components/rules/RuleValueInput';

const VALUE_MODES: readonly ValueControl['mode'][] = ['value', 'path', 'bind'];

const pathOptionsOf = (path: NonNullable<ValueControl['path']>) => {
  const current = path.value;
  if (!current) return [];
  const offered = path.scopes.some((scope) =>
    scope.options.some((option) => option.value === current),
  );
  return offered ? [] : [{ value: current, label: current }];
};

export type RuleValueProps = {
  value: ValueControl;
};

export const RuleValue = ({ value }: RuleValueProps) => {
  if (value.input === 'none') return null;
  return (
    <>
      <Select
        aria-label="Compare to"
        className="w-36"
        options={value.modeOptions}
        value={value.mode}
        onChange={(mode) => {
          const next = VALUE_MODES.find((known) => known === mode);
          if (next) value.setMode(next);
        }}
      />
      {value.mode === 'path' && value.path ? (
        <RuleFieldSelect
          label="Other field"
          value={value.path.value}
          options={pathOptionsOf(value.path)}
          scopes={value.path.scopes}
          onChange={value.path.set}
        />
      ) : null}
      {value.mode === 'bind' && value.bind ? (
        <Input
          aria-label="Binding"
          placeholder="Binding name"
          className="w-44"
          value={value.bind.value ?? ''}
          onChange={(event) => value.bind?.set(event.target.value)}
        />
      ) : null}
      {value.mode === 'value' ? <RuleValueInput value={value} /> : null}
    </>
  );
};
