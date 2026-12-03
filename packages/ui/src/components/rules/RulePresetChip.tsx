/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { OptionIcon } from '@template/ui/components/primitives/OptionIcon';

export type RulePresetChipProps = {
  icon?: string;
  label: string;
};

export const RulePresetChip = ({ icon, label }: RulePresetChipProps) => (
  <span className="flex items-center gap-1.5 text-sm font-medium">
    {icon ? <OptionIcon icon={icon} label={label} /> : null}
    {label}
  </span>
);
