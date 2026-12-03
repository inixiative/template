/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { PickOption } from '@inixiative/rules-builder';
import { OptionIcon } from '@template/ui/components/primitives/OptionIcon';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleFieldPickerDialog } from '@template/ui/components/rules/RuleFieldPickerDialog';
import { decoratedFieldIcon } from '@template/ui/lib/rules/decoratedFieldIcon';
import { cn } from '@template/ui/lib/utils';
import { startTransition, useContext, useState } from 'react';

export type RuleFieldPickerButtonProps = {
  selected: string | null | undefined;
  options: readonly PickOption[];
  set: (name: string) => void;
};

export const RuleFieldPickerButton = ({ selected, options, set }: RuleFieldPickerButtonProps) => {
  const { groups, rootIcon, decoration, source, elementModel } =
    useContext(RuleBuilderScopeContext);
  const [isOpen, setIsOpen] = useState(false);
  const current = selected ? options.find((option) => option.value === selected) : undefined;
  const fallbackIcon = current && !groups.facetIds.has(current.value) ? rootIcon : undefined;
  const currentIcon = current
    ? (current.icon ??
      decoratedFieldIcon(decoration, elementModel ?? source?.model, current.value) ??
      fallbackIcon)
    : undefined;

  return (
    <>
      <button
        type="button"
        data-slot="rule-field-picker"
        onClick={() => setIsOpen(true)}
        className={cn(
          'flex h-9 min-w-36 flex-1 items-center gap-2 rounded-md border bg-card px-2.5 text-left text-sm transition-colors hover:border-primary',
          current ? 'border-border' : 'border-dashed text-muted-foreground hover:text-primary',
        )}
      >
        {current && currentIcon ? <OptionIcon icon={currentIcon} label={current.label} /> : null}
        {current ? <span className="truncate">{current.label}</span> : null}
        {current ? null : <Icon icon="lucide:plus" className="size-3.5 flex-none" />}
        {current ? null : 'Select condition…'}
        <Icon
          icon="lucide:chevron-down"
          className="ml-auto size-3.5 flex-none text-muted-foreground"
        />
      </button>
      {isOpen ? (
        <RuleFieldPickerDialog
          selected={selected}
          options={options}
          onSelect={(name) => {
            startTransition(() => set(name));
            setIsOpen(false);
          }}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </>
  );
};
