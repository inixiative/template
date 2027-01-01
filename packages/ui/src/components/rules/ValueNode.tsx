/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueNode as ValueNodeDescriptor } from '@inixiative/rules-builder';
import { RuleRemoveButton } from '@template/ui/components/rules/RuleRemoveButton';
import {
  ValueAggregateBody,
  ValueAggregateHeader,
} from '@template/ui/components/rules/ValueAggregate';
import { ValueIfBody } from '@template/ui/components/rules/ValueIf';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import {
  ValueListActions,
  ValueListBody,
  ValueListHeader,
} from '@template/ui/components/rules/ValueList';
import { ValueLiteralHeader } from '@template/ui/components/rules/ValueLiteral';
import { ValueShapeSelect } from '@template/ui/components/rules/ValueShapeSelect';
import { ValueSourceHeader } from '@template/ui/components/rules/ValueSource';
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
    header = <ValueLiteralHeader node={node} />;
  } else if (node.kind === 'source') {
    header = <ValueSourceHeader node={node} />;
  } else if (node.kind === 'aggregate') {
    header = <ValueAggregateHeader node={node} />;
    body = <ValueAggregateBody node={node} />;
  } else if (node.kind === 'if') {
    header = <span className="text-sm font-medium">If</span>;
    body = <ValueIfBody node={node} />;
  } else {
    header = <ValueListHeader node={node} />;
    actions = <ValueListActions node={node} />;
    body = <ValueListBody node={node} />;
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
            {node.remove ? <RuleRemoveButton label="Remove value" onClick={node.remove} /> : null}
          </div>
        ) : null}
      </div>
      {body}
      <ValueIssues issues={node.issues} />
    </div>
  );
};
