/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Select } from '@template/ui/components/primitives/Select';
import {
  type ExpiryInput,
  type ExpiryPreset,
  expiryPresetToInput,
  formatRelativeExpiry,
} from '@template/ui/lib/expiry';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';

const CUSTOM_EXPIRY_VALUE = '__custom_expiry__';

type ExpirySelectProps<TValue extends string = string> = {
  id?: string;
  className?: string;
  disabled?: boolean;
  presets: readonly ExpiryPreset<TValue>[];
  value: ExpiryInput | undefined;
  onChange: (value: ExpiryInput) => void;
};

export const ExpirySelect = <TValue extends string>({
  presets,
  value,
  onChange,
  ...props
}: ExpirySelectProps<TValue>) => {
  const neverValue = (presets.find((entry) => entry.relativeMs === null)?.value ??
    presets[0]?.value ??
    '') as TValue;

  let selectedValue: TValue | typeof CUSTOM_EXPIRY_VALUE = neverValue;
  let customLabel: string | undefined;

  if (typeof value === 'string') {
    selectedValue = CUSTOM_EXPIRY_VALUE;
    customLabel = formatLocalDate(value);
  } else if (value !== null && value !== undefined) {
    const matched = presets.find((entry) => entry.relativeMs === value.relativeMs);
    if (matched) {
      selectedValue = matched.value;
    } else {
      selectedValue = CUSTOM_EXPIRY_VALUE;
      customLabel = formatRelativeExpiry(value.relativeMs);
    }
  }

  return (
    <Select<TValue | typeof CUSTOM_EXPIRY_VALUE>
      {...props}
      value={selectedValue}
      onChange={(next) => {
        if (next === CUSTOM_EXPIRY_VALUE) return;
        onChange(expiryPresetToInput(presets, next));
      }}
      options={
        customLabel !== undefined
          ? [{ value: CUSTOM_EXPIRY_VALUE, label: customLabel }, ...presets]
          : presets
      }
    />
  );
};
