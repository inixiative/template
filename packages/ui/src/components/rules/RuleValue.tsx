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

const MODE_OPTIONS: { value: ValueControl['mode']; label: string }[] = [
  { value: 'value', label: 'a value' },
  { value: 'path', label: 'another field' },
  { value: 'bind', label: 'a binding' },
];

export type RuleValueProps = {
  value: ValueControl;
};

export const RuleValue = ({ value }: RuleValueProps) => {
  if (value.shape === 'none') return null;
  return (
    <>
      <Select
        aria-label="Compare to"
        className="w-36"
        options={MODE_OPTIONS}
        value={value.mode}
        onChange={value.setMode}
      />
      {value.mode === 'path' && value.path ? (
        <RuleFieldSelect
          label="Other field"
          value={value.path.value}
          options={
            value.path.value &&
            !value.path.scopes.some((scope) =>
              scope.options.some((option) => option.value === value.path?.value),
            )
              ? [{ value: value.path.value, label: value.path.value }]
              : []
          }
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
