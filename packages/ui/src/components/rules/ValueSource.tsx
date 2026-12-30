/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { SourceValueNode } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleFieldSelect } from '@template/ui/components/rules/RuleFieldSelect';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueShapeSelect } from '@template/ui/components/rules/ValueShapeSelect';

const SOURCE_MODE_LABELS: Record<'path' | 'bind', string> = {
  path: 'Field',
  bind: 'Binding',
};

export type ValueSourceProps = {
  node: SourceValueNode;
};

export const ValueSource = ({ node }: ValueSourceProps) => {
  const invalid = node.issues.length > 0 || node.accepted === false;
  const labeled = node.mode.options.map((option) => {
    const value = option.value as 'path' | 'bind';
    return { value, label: SOURCE_MODE_LABELS[value] };
  });
  const modeOptions = labeled.some((option) => option.value === node.mode.value)
    ? labeled
    : [...labeled, { value: node.mode.value, label: SOURCE_MODE_LABELS[node.mode.value] }];

  return (
    <div
      data-slot="value-source"
      aria-invalid={invalid}
      className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2 aria-[invalid=true]:border-destructive/60"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        {modeOptions.length > 1 ? (
          <Select
            aria-label="Source mode"
            className="w-32"
            options={modeOptions}
            value={node.mode.value}
            onChange={node.mode.set}
          />
        ) : null}
        {node.mode.value === 'path' && node.sourcePath ? (
          <RuleFieldSelect
            label="Source field"
            value={node.sourcePath.value}
            options={node.sourcePath.options}
            onChange={node.sourcePath.set}
          />
        ) : null}
        {node.mode.value === 'bind' && node.bindName ? (
          <Input
            aria-label="Binding"
            placeholder="Binding name"
            className="w-44"
            value={node.bindName.value ?? ''}
            onChange={(event) => node.bindName?.set(event.target.value)}
          />
        ) : null}
        {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
      </div>
      <ValueIssues issues={node.issues} />
    </div>
  );
};
