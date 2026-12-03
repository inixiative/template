/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { PickOption } from '@inixiative/rules-builder';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleFieldPickerButton } from '@template/ui/components/rules/RuleFieldPickerButton';
import { containersWithOptions } from '@template/ui/lib/rules/containersWithOptions';
import { flagHiddenAnchorFields } from '@template/ui/lib/rules/flagHiddenAnchorFields';
import { relabelElementFields } from '@template/ui/lib/rules/relabelElementFields';
import { startTransition, useContext, useMemo, useState } from 'react';

export type RuleFacetFieldPickerProps = {
  selected: string | null | undefined;
  options: readonly PickOption[];
  set: (name: string) => void;
};

export const RuleFacetFieldPicker = ({
  selected,
  options: rawOptions,
  set,
}: RuleFacetFieldPickerProps) => {
  const { groups, rootLabel, rootIcon, sentence, decoration, elementModel, source } =
    useContext(RuleBuilderScopeContext);
  const [browsing, setBrowsing] = useState<string | null>(null);
  const options = useMemo(() => {
    const decorated = elementModel
      ? relabelElementFields(rawOptions, decoration, elementModel)
      : flagHiddenAnchorFields(rawOptions, decoration, source, groups.facetIds);
    return decorated.filter((option) => !option.hidden || option.value === selected);
  }, [rawOptions, decoration, elementModel, source, groups, selected]);
  const pick = (next: string) => {
    if (next) startTransition(() => set(next));
  };

  if (sentence && !elementModel)
    return <RuleFieldPickerButton selected={selected} options={options} set={set} />;

  const containers = containersWithOptions(groups, options);
  if (!containers.length)
    return (
      <SearchableSelect
        aria-label="Field"
        options={options}
        value={selected ?? ''}
        onChange={pick}
        placeholder="field"
        className="h-9 w-56"
      />
    );

  const selectedHome = selected
    ? (groups.containerOf.get(selected) ??
      (containers.some((container) => container.id === selected) ? selected : ''))
    : null;
  const browsed = browsing ?? selectedHome ?? '';
  const shown = containers.some((container) => container.id === browsed) ? browsed : '';
  const shownOptions =
    shown === ''
      ? options.filter((option) => !groups.facetIds.has(option.value))
      : options.filter((option) => groups.containerOf.get(option.value) === shown);

  return (
    <>
      <SearchableSelect
        aria-label="Source"
        options={[
          { value: '', label: rootLabel, icon: rootIcon },
          ...containers.map(({ id, label, icon }) => ({ value: id, label, icon })),
        ]}
        value={shown}
        onChange={setBrowsing}
        placeholder="source"
        className="h-9 w-44"
      />
      <SearchableSelect
        aria-label="Field"
        options={shownOptions}
        value={selected && shownOptions.some((option) => option.value === selected) ? selected : ''}
        onChange={pick}
        placeholder="field"
        className="h-9 w-52"
      />
    </>
  );
};
