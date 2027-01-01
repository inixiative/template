/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueNode as ValueNodeDescriptor } from '@inixiative/rules-builder';
import { RemoveButton } from '@template/ui/components/rules/shared/RemoveButton';
import {
  AggregateValueBody,
  AggregateValueHeader,
} from '@template/ui/components/rules/value/AggregateValue';
import { IfValueBody } from '@template/ui/components/rules/value/IfValue';
import {
  ListValueActions,
  ListValueBody,
  ListValueHeader,
} from '@template/ui/components/rules/value/ListValue';
import { LiteralValueHeader } from '@template/ui/components/rules/value/LiteralValue';
import { SourceValueHeader } from '@template/ui/components/rules/value/SourceValue';
import { ValidationIssues } from '@template/ui/components/rules/value/ValidationIssues';
import { ValueShapeSelect } from '@template/ui/components/rules/value/ValueShapeSelect';
import { cn } from '@template/ui/lib/utils';
import type { ReactNode } from 'react';

const CONTAINER_CLASS_BY_KIND: Record<ValueNodeDescriptor['kind'], string> = {
  literal: 'flex flex-col gap-1.5 rounded-md border border-border bg-background p-2',
  source: 'flex flex-col gap-1.5 rounded-md border border-border bg-background p-2',
  aggregate:
    'flex flex-col gap-2 rounded-lg border border-l-2 border-border border-l-primary bg-muted/20 p-2.5',
  if: 'flex flex-col gap-2 rounded-lg border border-l-2 border-border border-l-muted-foreground bg-muted/20 p-2.5',
  list: 'flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2.5',
};

export type ValueNodeProps = {
  node: ValueNodeDescriptor;
};

export const ValueNode = ({ node }: ValueNodeProps) => {
  const invalid = node.issues.length > 0 || node.accepted === false;

  let header: ReactNode = null;
  let actions: ReactNode = null;
  let body: ReactNode = null;

  if (node.kind === 'literal') {
    header = <LiteralValueHeader node={node} />;
  } else if (node.kind === 'source') {
    header = <SourceValueHeader node={node} />;
  } else if (node.kind === 'aggregate') {
    header = <AggregateValueHeader node={node} />;
    body = <AggregateValueBody node={node} />;
  } else if (node.kind === 'if') {
    header = <span className="text-sm font-medium">If</span>;
    body = <IfValueBody node={node} />;
  } else {
    header = <ListValueHeader node={node} />;
    actions = <ListValueActions node={node} />;
    body = <ListValueBody node={node} />;
  }

  return (
    <div
      data-slot={`value-${node.kind}`}
      aria-invalid={invalid}
      className={cn(
        CONTAINER_CLASS_BY_KIND[node.kind],
        'aria-[invalid=true]:border-destructive/60',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ValueShapeSelect shape={node.shape} />
        {header}
        {actions || node.remove ? (
          <div className="ml-auto flex items-center gap-1">
            {actions}
            {node.remove ? <RemoveButton label="Remove value" onClick={node.remove} /> : null}
          </div>
        ) : null}
      </div>
      {body}
      <ValidationIssues issues={node.issues} />
    </div>
  );
};
