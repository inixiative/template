/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueControl, ValueInputControl } from '@inixiative/rules-builder';
import { castArray } from '@template/shared/utils/castArray';
import { Input } from '@template/ui/components/primitives/Input';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleDateWindowInput } from '@template/ui/components/rules/condition/RuleDateWindowInput';
import { useState } from 'react';

type EditableValueInput = ValueInputControl & Pick<ValueControl, 'current' | 'set' | 'options'>;

export type RuleValueInputProps = {
  value: EditableValueInput;
  label?: string;
};

const RuleListInput = ({ value, label }: { value: EditableValueInput; label: string }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      aria-label={label}
      placeholder="Comma-separated"
      className="w-56"
      value={draft ?? value.text}
      onBlur={() => setDraft(null)}
      onChange={(event) => {
        setDraft(event.target.value);
        value.set(value.parseText(event.target.value));
      }}
    />
  );
};

export const RuleValueInput = ({ value, label = 'Value' }: RuleValueInputProps) => {
  const setText = (text: string) => value.set(value.parseText(text));

  switch (value.input) {
    case 'none':
      return null;
    case 'dateWindow':
      return value.dateWindow ? (
        <RuleDateWindowInput current={value.current} dateWindow={value.dateWindow} />
      ) : null;
    case 'dateValue':
      return (
        <>
          {value.dateForm ? (
            <Select
              aria-label="Date form"
              className="w-28"
              options={value.dateForm.options}
              value={value.dateForm.value}
              onChange={value.dateForm.set}
            />
          ) : null}
          {value.dateWindow ? (
            <RuleDateWindowInput current={value.current} dateWindow={value.dateWindow} />
          ) : (
            <Input
              aria-label={label}
              type="date"
              className="w-44"
              value={value.text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </>
      );
    case 'range': {
      const range = value.range;
      if (!range) return null;
      return (
        <>
          <Input
            aria-label="From"
            type={range.input}
            className="w-36"
            value={range.from.text}
            onChange={(event) => range.from.set(event.target.value)}
          />
          <span className="text-sm text-muted-foreground">and</span>
          <Input
            aria-label="To"
            type={range.input}
            className="w-36"
            value={range.to.text}
            onChange={(event) => range.to.set(event.target.value)}
          />
        </>
      );
    }
    case 'multiSelect':
      return (
        <SearchableSelect
          multiple
          aria-label={label}
          placeholder="Pick values"
          className="w-56"
          options={value.options ?? []}
          value={value.current == null ? [] : castArray(value.current).map(String)}
          onChange={value.set}
        />
      );
    case 'select':
      return (
        <SearchableSelect
          aria-label={label}
          placeholder="Pick a value"
          className="w-56"
          options={value.options ?? []}
          value={value.text}
          onChange={setText}
        />
      );
    case 'list':
      return <RuleListInput value={value} label={label} />;
    case 'boolean':
      return (
        <Select
          aria-label={label}
          className="w-28"
          placeholder="Pick"
          options={value.booleanOptions ?? []}
          value={value.text}
          onChange={setText}
        />
      );
    default:
      return (
        <Input
          aria-label={label}
          type={value.input}
          className="w-44"
          value={value.text}
          onChange={(event) => setText(event.target.value)}
        />
      );
  }
};
