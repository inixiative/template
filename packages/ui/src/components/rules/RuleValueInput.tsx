/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { NUMERIC_KINDS } from '@inixiative/json-rules';
import type { ValueControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleDateWindowInput } from '@template/ui/components/rules/RuleDateWindowInput';
import { numberFromInputText } from '@template/ui/lib/numberFromInputText';
import { castArray, isPlainObject } from 'lodash-es';
import { useState } from 'react';

export type RuleValueInputProps = {
  value: Pick<ValueControl, 'current' | 'shape' | 'kind' | 'options' | 'set'>;
  label?: string;
};

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
];

const DATE_MODE_OPTIONS = [
  { value: 'date', label: 'a date' },
  { value: 'relative', label: 'relative' },
];

const textOf = (value: unknown) => (value == null ? '' : String(value));

const RuleListTextInput = ({
  value,
  label,
  isNumeric,
}: {
  value: RuleValueInputProps['value'];
  label: string;
  isNumeric: boolean;
}) => {
  const [text, setText] = useState(() =>
    value.current == null ? '' : castArray(value.current).join(', '),
  );
  return (
    <Input
      aria-label={label}
      placeholder="Comma-separated"
      className="w-56"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const items = event.target.value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
        value.set(isNumeric ? items.flatMap((item) => numberFromInputText(item) ?? []) : items);
      }}
    />
  );
};

export const RuleValueInput = ({ value, label = 'Value' }: RuleValueInputProps) => {
  const isNumeric = value.kind !== undefined && NUMERIC_KINDS.includes(value.kind);
  const isDate = value.kind === 'DateTime' || value.shape === 'dateRange';
  const inputType = isDate ? 'date' : isNumeric ? 'number' : 'text';
  const fromText = (text: string) =>
    isNumeric ? numberFromInputText(text) : text === '' ? undefined : text;
  const toText = (current: unknown) => {
    const text = textOf(current);
    return isDate ? text.slice(0, 10) : text;
  };

  if (value.shape === 'none') return null;
  if (value.shape === 'dateWindow')
    return <RuleDateWindowInput value={value.current} onChange={value.set} />;
  if (value.shape === 'dateValue') {
    const isRelative = isPlainObject(value.current);
    return (
      <>
        <Select
          aria-label="Date kind"
          className="w-28"
          options={DATE_MODE_OPTIONS}
          value={isRelative ? 'relative' : 'date'}
          onChange={(mode) => value.set(mode === 'relative' ? { ago: { days: 30 } } : undefined)}
        />
        {isRelative ? (
          <RuleDateWindowInput value={value.current} onChange={value.set} />
        ) : (
          <Input
            aria-label={label}
            type="date"
            className="w-44"
            value={toText(value.current)}
            onChange={(event) => value.set(fromText(event.target.value))}
          />
        )}
      </>
    );
  }
  if (value.shape === 'range' || value.shape === 'dateRange') {
    const [min, max] = castArray(value.current);
    return (
      <>
        <Input
          aria-label="From"
          type={inputType}
          className="w-36"
          value={toText(min)}
          onChange={(event) => value.set([fromText(event.target.value), max])}
        />
        <span className="text-sm text-muted-foreground">and</span>
        <Input
          aria-label="To"
          type={inputType}
          className="w-36"
          value={toText(max)}
          onChange={(event) => value.set([min, fromText(event.target.value)])}
        />
      </>
    );
  }
  const isList = value.shape === 'array' || value.shape === 'dayList';
  if (value.options && isList)
    return (
      <SearchableSelect
        multiple
        aria-label={label}
        placeholder="Pick values"
        className="w-56"
        options={value.options}
        value={value.current == null ? [] : castArray(value.current).map(String)}
        onChange={value.set}
      />
    );
  if (value.options)
    return (
      <SearchableSelect
        aria-label={label}
        placeholder="Pick a value"
        className="w-56"
        options={value.options}
        value={textOf(value.current)}
        onChange={(next) => value.set(next || undefined)}
      />
    );
  if (isList) return <RuleListTextInput value={value} label={label} isNumeric={isNumeric} />;
  if (value.kind === 'Boolean')
    return (
      <Select
        aria-label={label}
        className="w-28"
        placeholder="Pick"
        options={BOOLEAN_OPTIONS}
        value={typeof value.current === 'boolean' ? String(value.current) : ''}
        onChange={(next) => value.set(next === 'true')}
      />
    );
  return (
    <Input
      aria-label={label}
      type={inputType}
      className="w-44"
      value={toText(value.current)}
      onChange={(event) => value.set(fromText(event.target.value))}
    />
  );
};
