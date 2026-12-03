/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { PickOption } from '@inixiative/rules-builder';
import { Modal } from '@template/ui/components/layout/Modal';
import { Input } from '@template/ui/components/primitives/Input';
import { OptionIcon } from '@template/ui/components/primitives/OptionIcon';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { decoratedFieldIcon } from '@template/ui/lib/rules/decoratedFieldIcon';
import { cn } from '@template/ui/lib/utils';
import { countBy } from 'lodash-es';
import { useContext, useDeferredValue, useMemo, useState } from 'react';

export type RuleFieldPickerDialogProps = {
  selected: string | null | undefined;
  options: readonly PickOption[];
  onSelect: (name: string) => void;
  onClose: () => void;
};

export const RuleFieldPickerDialog = ({
  selected,
  options,
  onSelect,
  onClose,
}: RuleFieldPickerDialogProps) => {
  const { groups, rootLabel, rootIcon, decoration, source, elementModel } =
    useContext(RuleBuilderScopeContext);
  const homeOf = (value: string) => groups.containerOf.get(value) ?? '';
  const selectedHome = selected
    ? (groups.containerOf.get(selected) ??
      (groups.containers.some((container) => container.id === selected) ? selected : ''))
    : '';
  const [browsing, setBrowsing] = useState(selectedHome);
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search).trim().toLowerCase();

  const sources = useMemo(
    () => [{ id: '', label: rootLabel, icon: rootIcon }, ...groups.containers],
    [groups, rootLabel, rootIcon],
  );
  const countBySource = countBy(options, (option) => homeOf(option.value));
  const sourceLabelOf = new Map(sources.map((entry) => [entry.id, entry.label]));
  const sourceIconOf = new Map(sources.map((entry) => [entry.id, entry.icon]));
  const model = elementModel ?? source?.model;
  const iconOf = (option: PickOption) =>
    option.icon ??
    decoratedFieldIcon(decoration, model, option.value) ??
    sourceIconOf.get(homeOf(option.value));
  const shownOptions = query
    ? options.filter((option) => option.label.toLowerCase().includes(query))
    : options.filter((option) => homeOf(option.value) === browsing);

  return (
    <Modal
      open
      onClose={onClose}
      title="Choose a condition"
      size="large"
      className="h-[620px] max-w-4xl"
    >
      <div data-slot="rule-field-picker-dialog" className="-m-6 flex h-full">
        <div className="flex w-56 flex-none flex-col border-r bg-muted/40">
          <div className="border-b px-4 py-3.5">
            <p className="text-sm font-medium">Data sources</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Select a source to view its fields
            </p>
          </div>
          <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
            {sources.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  setBrowsing(entry.id);
                  setSearch('');
                }}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
                  browsing === entry.id && !query
                    ? 'bg-background font-medium shadow-sm'
                    : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                )}
              >
                {entry.icon ? <OptionIcon icon={entry.icon} label={entry.label} /> : null}
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {countBySource[entry.id] ?? 0}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative border-b px-5 py-3.5">
            <Icon
              icon="lucide:search"
              className="absolute top-1/2 left-8 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="Search fields"
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search fields…"
              className="pl-9"
            />
          </div>
          <div className="flex-1 overflow-y-auto p-5">
            {shownOptions.length ? (
              <div className="grid grid-cols-2 content-start gap-3">
                {shownOptions.map((option) => {
                  const icon = iconOf(option);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => onSelect(option.value)}
                      className={cn(
                        'flex items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary hover:bg-primary/5',
                        option.value === selected && 'border-primary bg-primary/5',
                      )}
                    >
                      <span className="flex size-9 flex-none items-center justify-center overflow-hidden rounded-lg bg-primary/10 text-primary">
                        {icon ? (
                          <OptionIcon icon={icon} label={option.label} />
                        ) : (
                          <span className="text-sm font-semibold">
                            {option.label.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{option.label}</span>
                        {query ? (
                          <span className="block truncate text-xs text-muted-foreground">
                            {sourceLabelOf.get(homeOf(option.value))}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
                {query ? 'No fields match your search' : 'No fields from this source yet'}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
