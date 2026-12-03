/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { LeafNode } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleFieldSelect } from '@template/ui/components/rules/RuleFieldSelect';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { RuleValue } from '@template/ui/components/rules/RuleValue';

const LITERAL_OPTIONS = [
  { value: 'true', label: 'Always' },
  { value: 'false', label: 'Never' },
];

export type RuleLeafProps = {
  node: LeafNode;
};

export const RuleLeaf = ({ node }: RuleLeafProps) => (
  <div
    data-slot="rule-leaf"
    aria-invalid={!node.valid}
    className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background p-2 aria-[invalid=true]:border-destructive/60"
  >
    {node.literal ? (
      <Select
        aria-label="Always or never"
        className="w-32"
        options={LITERAL_OPTIONS}
        value={String(node.literal.value)}
        onChange={(next) => node.literal?.set(next === 'true')}
      />
    ) : null}
    {node.field ? (
      <RuleFieldSelect
        label="Field"
        value={node.field.value}
        options={node.field.options}
        scopes={node.scopes}
        onChange={node.field.set}
      />
    ) : null}
    {node.field?.acceptsSubPath && node.field.setSubPath ? (
      <Input
        aria-label="JSON path"
        placeholder="json.path"
        className="w-36"
        value={node.field.subPath ?? ''}
        onChange={(event) => node.field?.setSubPath?.(event.target.value)}
      />
    ) : null}
    {node.operator ? (
      <Select
        aria-label="Operator"
        className="w-48"
        placeholder="Pick an operator"
        options={node.operator.options}
        value={node.operator.value ?? ''}
        onChange={node.operator.set}
      />
    ) : null}
    {node.value ? <RuleValue value={node.value} /> : null}
    <RuleRemoveButton label="Remove rule" onClick={node.remove} />
  </div>
);
