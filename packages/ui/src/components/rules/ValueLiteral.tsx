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

const ISO_DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;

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

const dateInputValueOf = (value: string): string | null => {
  if (value === '') return '';
  return ISO_DATE_PREFIX.exec(value)?.[0] ?? null;
};

const OpaqueLiteral = ({ value }: { value: unknown }) => (
  <code className="rounded bg-muted px-2 py-1 text-xs">{JSON.stringify(value)}</code>
);

const PrimitiveLiteralInput = ({
  nodeId,
  value,
  onChange,
}: {
  nodeId: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) => {
  const [numericDraft, setNumericDraft] = useState<{
    nodeId: string;
    source: number;
    text: string;
  } | null>(null);

  const primitive = primitiveKindOf(value);
  const numberText =
    typeof value === 'number' && numericDraft?.nodeId === nodeId && numericDraft.source === value
      ? numericDraft.text
      : String(value ?? '');

  return (
    <>
      <Select
        aria-label="Literal type"
        className="w-28"
        options={PRIMITIVE_OPTIONS}
        value={primitive}
        onChange={(next) => {
          setNumericDraft(null);
          onChange(defaultForPrimitive(next));
        }}
      />
      {primitive === 'boolean' ? (
        <Select
          aria-label="Literal value"
          className="w-28"
          options={BOOLEAN_OPTIONS}
          value={String(value)}
          onChange={(next) => onChange(next === 'true')}
        />
      ) : null}
      {primitive === 'number' ? (
        <Input
          aria-label="Literal value"
          type="number"
          className="w-36"
          value={numberText}
          onBlur={() => setNumericDraft(null)}
          onChange={(event) => {
            const source = typeof value === 'number' ? value : 0;
            const raw = event.currentTarget.value;
            const parsed = numberFromInput(event.currentTarget);
            if (parsed !== undefined) {
              setNumericDraft({ nodeId, source: parsed, text: raw });
              onChange(parsed);
            } else {
              setNumericDraft({ nodeId, source, text: raw });
            }
          }}
        />
      ) : null}
      {primitive === 'null' ? (
        <span className="text-sm italic text-muted-foreground">null</span>
      ) : null}
      {primitive === 'string' ? (
        <Input
          aria-label="Literal value"
          type="text"
          className="w-48"
          value={String(value ?? '')}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
    </>
  );
};

const renderLiteralControl = (node: LiteralValueNode) => {
  if (isOpaqueLiteral(node)) return <OpaqueLiteral value={node.value} />;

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

  if (node.coerceType === 'DateTime') {
    if (typeof node.value !== 'string') return <OpaqueLiteral value={node.value} />;
    const dateValue = dateInputValueOf(node.value);
    if (dateValue === null) return <OpaqueLiteral value={node.value} />;
    return (
      <Input
        aria-label="Literal value"
        type="date"
        className="w-44"
        value={dateValue}
        onChange={(event) => node.set(event.target.value)}
      />
    );
  }

  if (node.coerceType && NUMERIC_KINDS.includes(node.coerceType)) {
    if (typeof node.value !== 'string' && typeof node.value !== 'number')
      return <OpaqueLiteral value={node.value} />;
    return (
      <Input
        aria-label="Literal value"
        type="number"
        className="w-36"
        value={String(node.value)}
        onChange={(event) => node.set(event.target.value)}
      />
    );
  }

  return <PrimitiveLiteralInput nodeId={node.id} value={node.value} onChange={node.set} />;
};

export type ValueLiteralProps = {
  node: LiteralValueNode;
};

export const ValueLiteral = ({ node }: ValueLiteralProps) => {
  const invalid = node.issues.length > 0 || node.accepted === false;

  return (
    <div
      data-slot="value-literal"
      aria-invalid={invalid}
      className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2 aria-[invalid=true]:border-destructive/60"
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        {renderLiteralControl(node)}
        {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
      </div>
      <ValueIssues issues={node.issues} />
    </div>
  );
};
