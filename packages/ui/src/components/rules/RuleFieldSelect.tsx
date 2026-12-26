/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { PickOption, ScopeOption } from '@inixiative/rules-builder';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';

export type RuleFieldSelectProps = {
  label: string;
  value?: string;
  options: PickOption[];
  scopes?: ScopeOption[];
  onChange: (value: string) => void;
};

export const RuleFieldSelect = ({
  label,
  value,
  options,
  scopes = [],
  onChange,
}: RuleFieldSelectProps) => (
  <SearchableSelect
    aria-label={label}
    placeholder="Pick a field"
    className="w-56"
    value={value ?? ''}
    options={[
      ...options,
      ...scopes.flatMap((scope) =>
        scope.options.map((option) => ({ ...option, group: scope.label })),
      ),
    ]}
    onChange={(next) => {
      if (next) onChange(next);
    }}
  />
);
