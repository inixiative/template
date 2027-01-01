/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleValueInput } from '@template/ui/components/rules/condition/RuleValueInput';
import { RuleFieldSelect } from '@template/ui/components/rules/shared/RuleFieldSelect';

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
        onChange={value.setMode}
      />
      {value.mode === 'path' && value.path ? (
        <RuleFieldSelect
          label="Other field"
          value={value.path.value}
          options={value.path.options}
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
