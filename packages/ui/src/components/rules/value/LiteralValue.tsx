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
import { numberFromInput } from '@template/ui/lib/numberFromInput';
import { useState } from 'react';

type LiteralType = 'string' | 'number' | 'boolean' | 'null';

const ISO_DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;

const LITERAL_TYPE_OPTIONS: readonly { value: LiteralType; label: string }[] = [
  { value: 'string', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'null', label: 'Null' },
];

const BOOLEAN_OPTIONS = [
  { value: 'true', label: CONTROL_LABELS.boolean.true },
  { value: 'false', label: CONTROL_LABELS.boolean.false },
];

const literalTypeOf = (value: unknown): LiteralType => {
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  if (value === null) return 'null';
  return 'string';
};

const defaultForLiteralType = (type: LiteralType): unknown => {
  if (type === 'number') return 0;
  if (type === 'boolean') return true;
  if (type === 'null') return null;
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
    committedNumber: number;
    text: string;
  } | null>(null);

  const literalType = literalTypeOf(value);
  const numberText =
    typeof value === 'number' &&
    numericDraft?.nodeId === nodeId &&
    numericDraft.committedNumber === value
      ? numericDraft.text
      : String(value ?? '');

  return (
    <>
      <Select
        aria-label="Literal type"
        className="w-28"
        options={LITERAL_TYPE_OPTIONS}
        value={literalType}
        onChange={(next) => {
          setNumericDraft(null);
          onChange(defaultForLiteralType(next));
        }}
      />
      {literalType === 'boolean' ? (
        <Select
          aria-label="Literal value"
          className="w-28"
          options={BOOLEAN_OPTIONS}
          value={String(value)}
          onChange={(next) => onChange(next === 'true')}
        />
      ) : null}
      {literalType === 'number' ? (
        <Input
          aria-label="Literal value"
          type="number"
          className="w-36"
          value={numberText}
          onBlur={() => setNumericDraft(null)}
          onChange={(event) => {
            const committedNumber = typeof value === 'number' ? value : 0;
            const raw = event.currentTarget.value;
            const parsed = numberFromInput(event.currentTarget);
            if (parsed !== undefined) {
              setNumericDraft({ nodeId, committedNumber: parsed, text: raw });
              onChange(parsed);
            } else {
              setNumericDraft({ nodeId, committedNumber, text: raw });
            }
          }}
        />
      ) : null}
      {literalType === 'null' ? (
        <span className="text-sm italic text-muted-foreground">null</span>
      ) : null}
      {literalType === 'string' ? (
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

export type LiteralValueHeaderProps = {
  node: LiteralValueNode;
};

export const LiteralValueHeader = ({ node }: LiteralValueHeaderProps) => {
  if (isOpaqueLiteral(node)) return <OpaqueLiteral value={node.value} />;

  if (node.value instanceof Date)
    return (
      <Input
        aria-label="Literal value"
        type="date"
        className="w-44"
        value={Number.isNaN(node.value.getTime()) ? '' : node.value.toISOString().slice(0, 10)}
        onChange={(event) => {
          if (!event.target.value) {
            node.set('');
            return;
          }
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
