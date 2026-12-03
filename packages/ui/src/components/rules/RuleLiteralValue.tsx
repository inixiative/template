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
import { castArray } from 'lodash-es';

export type RuleLiteralValueProps = {
  value: Pick<ValueControl, 'current' | 'shape' | 'kind' | 'options' | 'set'>;
};

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'true' },
  { value: 'false', label: 'false' },
];

const textOf = (value: unknown) => (value == null ? '' : String(value));

export const RuleLiteralValue = ({ value }: RuleLiteralValueProps) => {
  const isNumeric = value.kind !== undefined && NUMERIC_KINDS.includes(value.kind);
  const isDate = value.kind === 'DateTime' || value.shape === 'dateRange';
  const inputType = isDate ? 'date' : isNumeric ? 'number' : 'text';
  const fromText = (text: string) => (text === '' ? undefined : isNumeric ? Number(text) : text);
  const toText = (current: unknown) => {
    const text = textOf(current);
    return isDate ? text.slice(0, 10) : text;
  };

  if (value.shape === 'none') return null;
  if (value.shape === 'dateWindow')
    return <RuleDateWindowInput value={value.current} onChange={value.set} />;
  if (value.shape === 'range' || value.shape === 'dateRange') {
    const [min, max] = Array.isArray(value.current) ? value.current : [undefined, undefined];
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
        aria-label="Values"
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
        aria-label="Value"
        placeholder="Pick a value"
        className="w-56"
        options={value.options}
        value={textOf(value.current)}
        onChange={(next) => value.set(next || undefined)}
      />
    );
  if (isList)
    return (
      <Input
        aria-label="Values"
        placeholder="Comma-separated"
        className="w-56"
        value={value.current == null ? '' : castArray(value.current).join(', ')}
        onChange={(event) =>
          value.set(
            event.target.value
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean)
              .map((item) => (isNumeric ? Number(item) : item)),
          )
        }
      />
    );
  if (value.kind === 'Boolean')
    return (
      <Select
        aria-label="Value"
        className="w-28"
        placeholder="Pick"
        options={BOOLEAN_OPTIONS}
        value={typeof value.current === 'boolean' ? String(value.current) : ''}
        onChange={(next) => value.set(next === 'true')}
      />
    );
  return (
    <Input
      aria-label="Value"
      type={inputType}
      className="w-44"
      value={toText(value.current)}
      onChange={(event) => value.set(fromText(event.target.value))}
    />
  );
};
