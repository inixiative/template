/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { SourceValueNode } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleFieldSelect } from '@template/ui/components/rules/shared/RuleFieldSelect';

const SOURCE_MODE_LABELS: Record<'path' | 'bind', string> = {
  path: 'Field',
  bind: 'Binding',
};

export type SourceValueHeaderProps = {
  node: SourceValueNode;
};

export const SourceValueHeader = ({ node }: SourceValueHeaderProps) => {
  const labeledOptions = node.mode.options.map((option) => {
    const value = option.value as 'path' | 'bind';
    return { value, label: SOURCE_MODE_LABELS[value] };
  });
  const modeOptions = labeledOptions.some((option) => option.value === node.mode.value)
    ? labeledOptions
    : [...labeledOptions, { value: node.mode.value, label: SOURCE_MODE_LABELS[node.mode.value] }];

  return (
    <>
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
    </>
  );
};
