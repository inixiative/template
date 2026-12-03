/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Input } from '@template/ui/components/primitives/Input';
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '@template/ui/components/primitives/SearchableSelect';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleValueChipsInput } from '@template/ui/components/rules/RuleValueChipsInput';
import { leafValueFromInputText } from '@template/ui/lib/rules/leafValueFromInputText';
import { cn } from '@template/ui/lib/utils';

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'True' },
  { value: 'false', label: 'False' },
];

const isNumberKind = (kind: string | undefined) => kind === 'Int' || kind === 'Float';

export type RuleValueInputProps = {
  kind?: string;
  shape?: string;
  options?: readonly SearchableSelectOption[];
  value: unknown;
  onChange: (next: unknown) => void;
  placeholder?: string;
  isEmpty?: boolean;
  className?: string;
  'aria-label'?: string;
};

export const RuleValueInput = ({
  kind,
  shape,
  options,
  value,
  onChange,
  placeholder,
  isEmpty = false,
  className,
  'aria-label': ariaLabel = 'Value',
}: RuleValueInputProps) => {
  const fieldClassName = cn('h-9', isEmpty && 'border-dashed', className);
  const text = value == null ? '' : String(value);

  if (shape === 'array' || shape === 'dayList') {
    const values = Array.isArray(value) ? value.map(String) : [];
    if (options)
      return (
        <SearchableSelect
          multiple
          aria-label={ariaLabel}
          options={options}
          value={values}
          onChange={onChange}
          placeholder={placeholder}
          className={fieldClassName}
        />
      );
    return (
      <RuleValueChipsInput
        aria-label={ariaLabel === 'Value' ? 'Add value' : ariaLabel}
        value={values}
        onChange={onChange}
        isNumeric={isNumberKind(kind)}
        className={className}
      />
    );
  }

  if (kind === 'Boolean')
    return (
      <Select
        aria-label={ariaLabel}
        options={BOOLEAN_OPTIONS}
        value={text === 'true' || text === 'false' ? text : ''}
        onChange={(next) => onChange(next === 'true')}
        placeholder={placeholder ?? 'value'}
        className={fieldClassName}
      />
    );

  if (options)
    return (
      <SearchableSelect
        aria-label={ariaLabel}
        options={options}
        value={text}
        onChange={(next) => {
          if (next !== '') onChange(next);
        }}
        placeholder={placeholder ?? 'value'}
        className={fieldClassName}
      />
    );

  if (kind === 'DateTime')
    return (
      <Input
        type="date"
        aria-label={ariaLabel}
        value={text.slice(0, 10)}
        onChange={(event) => onChange(event.target.value || undefined)}
        className={fieldClassName}
      />
    );

  return (
    <Input
      type={isNumberKind(kind) ? 'number' : 'text'}
      step={kind === 'Float' ? 'any' : undefined}
      aria-label={ariaLabel}
      value={text}
      onChange={(event) => onChange(leafValueFromInputText(kind, event.target.value))}
      placeholder={placeholder}
      data-empty={isEmpty || undefined}
      className={fieldClassName}
    />
  );
};
