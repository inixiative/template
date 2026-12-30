/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { NUMERIC_KINDS } from '@inixiative/json-rules';
import { CONTROL_LABELS, type LiteralValueNode } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueShapeSelect } from '@template/ui/components/rules/ValueShapeSelect';
import { numberFromInput } from '@template/ui/lib/numberFromInput';
import { useState } from 'react';

type PrimitiveKind = 'string' | 'number' | 'boolean' | 'null';

const PRIMITIVE_OPTIONS: readonly { value: PrimitiveKind; label: string }[] = [
  { value: 'string', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'null', label: 'Null' },
];

const BOOLEAN_OPTIONS = [
  { value: 'true', label: CONTROL_LABELS.boolean.true },
  { value: 'false', label: CONTROL_LABELS.boolean.false },
];

const primitiveKindOf = (value: unknown): PrimitiveKind => {
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (value === null) return 'null';
  return 'string';
};

const defaultForPrimitive = (kind: PrimitiveKind): unknown => {
  if (kind === 'number') return 0;
  if (kind === 'boolean') return true;
  if (kind === 'null') return null;
  return '';
};

const isOpaqueLiteral = (node: LiteralValueNode) =>
  node.shape.value === 'date' ||
  (node.value !== null && typeof node.value === 'object' && !(node.value instanceof Date));

export type ValueLiteralProps = {
  node: LiteralValueNode;
};

export const ValueLiteral = ({ node }: ValueLiteralProps) => {
  const [numericDraft, setNumericDraft] = useState<{ source: number; text: string } | null>(null);
  const invalid = node.issues.length > 0 || node.accepted === false;

  const renderControl = () => {
    if (isOpaqueLiteral(node))
      return (
        <code className="rounded bg-muted px-2 py-1 text-xs">{JSON.stringify(node.value)}</code>
      );

    if (node.coerceType === 'DateTime')
      return (
        <Input
          aria-label="Literal value"
          type="date"
          className="w-44"
          value={typeof node.value === 'string' ? node.value : ''}
          onChange={(event) => node.set(event.target.value)}
        />
      );

    if (node.coerceType && NUMERIC_KINDS.includes(node.coerceType))
      return (
        <Input
          aria-label="Literal value"
          type="number"
          className="w-36"
          value={node.value == null ? '' : String(node.value)}
          onChange={(event) => node.set(event.target.value)}
        />
      );

    if (node.value instanceof Date)
      return (
        <Input
          aria-label="Literal value"
          type="date"
          className="w-44"
          value={Number.isNaN(node.value.getTime()) ? '' : node.value.toISOString().slice(0, 10)}
          onChange={(event) => {
            if (!event.target.value) return;
            const parsed = new Date(event.target.value);
            if (!Number.isNaN(parsed.getTime())) node.set(parsed);
          }}
        />
      );

    const primitive = primitiveKindOf(node.value);
    const numberText =
      typeof node.value === 'number' && numericDraft?.source === node.value
        ? numericDraft.text
        : String(node.value ?? '');

    const renderPrimitiveInput = () => {
      if (primitive === 'boolean')
        return (
          <Select
            aria-label="Literal value"
            className="w-28"
            options={BOOLEAN_OPTIONS}
            value={String(node.value)}
            onChange={(next) => node.set(next === 'true')}
          />
        );
      if (primitive === 'number')
        return (
          <Input
            aria-label="Literal value"
            type="number"
            className="w-36"
            value={numberText}
            onBlur={() => setNumericDraft(null)}
            onChange={(event) => {
              const source = typeof node.value === 'number' ? node.value : 0;
              const raw = event.currentTarget.value;
              const parsed = numberFromInput(event.currentTarget);
              if (parsed !== undefined) {
                setNumericDraft({ source: parsed, text: raw });
                node.set(parsed);
              } else {
                setNumericDraft({ source, text: raw });
              }
            }}
          />
        );
      if (primitive === 'null')
        return <span className="text-sm italic text-muted-foreground">null</span>;
      return (
        <Input
          aria-label="Literal value"
          type="text"
          className="w-48"
          value={String(node.value ?? '')}
          onChange={(event) => node.set(event.target.value)}
        />
      );
    };

    return (
      <>
        <Select
          aria-label="Literal type"
          className="w-28"
          options={PRIMITIVE_OPTIONS}
          value={primitive}
          onChange={(next) => {
            setNumericDraft(null);
            node.set(defaultForPrimitive(next));
          }}
        />
        {renderPrimitiveInput()}
      </>
    );
  };

  return (
    <div
      data-slot="value-literal"
      aria-invalid={invalid}
      className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2 aria-[invalid=true]:border-destructive/60"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        {renderControl()}
        {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
      </div>
      <ValueIssues issues={node.issues} />
    </div>
  );
};
