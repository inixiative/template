/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { CategorizationMatch } from '@inixiative/json-rules';
import {
  type UseCategorizationBuilderOptions,
  useCategorizationBuilder,
} from '@inixiative/rules-builder';
import { Button } from '@template/ui/components/primitives/Button';
import { Select } from '@template/ui/components/primitives/Select';
import { CategorizationCase } from '@template/ui/components/rules/CategorizationCase';
import { ValueIssues } from '@template/ui/components/rules/ValueIssues';
import { ValueNode } from '@template/ui/components/rules/ValueNode';
import { ValueTypeBadge } from '@template/ui/components/rules/ValueTypeBadge';
import { cn } from '@template/ui/lib/utils';

export type CategorizationBuilderProps = UseCategorizationBuilderOptions & {
  disabled?: boolean;
  className?: string;
};

export const CategorizationBuilder = ({
  disabled = false,
  className,
  ...options
}: CategorizationBuilderProps) => {
  const { root } = useCategorizationBuilder(options);
  const invalid = root.issues.length > 0 || root.accepted === false;

  return (
    <div
      data-slot="categorization-builder"
      inert={disabled}
      aria-disabled={disabled || undefined}
      aria-invalid={invalid}
      className={cn('flex flex-col gap-3', disabled && 'opacity-60', className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Return</span>
        <Select
          aria-label="Match mode"
          className="w-52"
          options={root.match.options.map((option) => ({
            value: option.value as CategorizationMatch,
            label: option.label,
          }))}
          value={root.match.value}
          onChange={root.match.set}
        />
        <ValueTypeBadge type={root.type} accepted={root.accepted} />
        <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={root.addCase}>
          + Case
        </Button>
      </div>
      {root.cases.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {root.cases.map((category) => (
            <CategorizationCase key={category.id} category={category} />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
          No cases yet
        </div>
      )}
      {root.default ? (
        <div
          data-slot="categorization-default"
          className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Otherwise</span>
            {root.removeDefault ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={root.removeDefault}
              >
                Remove otherwise
              </Button>
            ) : null}
          </div>
          <ValueNode node={root.default} />
        </div>
      ) : null}
      {!root.default && root.addDefault ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={root.addDefault}
        >
          + Otherwise
        </Button>
      ) : null}
      <ValueIssues issues={root.issues} />
    </div>
  );
};
