/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleTarget } from '@inixiative/json-rules';
import {
  asGroupRoot,
  type Decoration,
  type RuleBuilderSource,
  type SourceValues,
  useRuleBuilder,
} from '@inixiative/rules-builder';
import { Badge } from '@template/ui/components/primitives/Badge';
import { RuleBuilderScopeContext } from '@template/ui/components/rules/RuleBuilderScopeContext';
import { RuleBuilderTreeContext } from '@template/ui/components/rules/RuleBuilderTreeContext';
import { RuleNode } from '@template/ui/components/rules/RuleNode';
import {
  type RuleSentence,
  RuleSentenceRoot,
} from '@template/ui/components/rules/RuleSentenceRoot';
import { facetGroupsOfDecoration } from '@template/ui/lib/rules/facetGroupsOfDecoration';
import type { RuleBuilderScope } from '@template/ui/lib/rules/RuleBuilderScope';
import type { RuleBuilderTree } from '@template/ui/lib/rules/RuleBuilderTree';
import type { RuleBuilderValue } from '@template/ui/lib/rules/RuleBuilderValue';
import { sourceWithDecoratedFieldOrder } from '@template/ui/lib/rules/sourceWithDecoratedFieldOrder';
import { cn } from '@template/ui/lib/utils';
import { type ReactNode, useMemo } from 'react';

export type { RuleBuilderValue } from '@template/ui/lib/rules/RuleBuilderValue';

export type RuleBuilderProps = {
  source: RuleBuilderSource;
  sourceValues?: SourceValues[];
  defaultValue?: RuleBuilderValue;
  onChange?: (value: RuleBuilderValue) => void;
  maxDepth?: number;
  labels?: Record<string, string>;
  valueLabels?: Record<string, Record<string, string>>;
  operatorLabels?: Record<string, string>;
  decoration?: Decoration;
  narrowing?: ReactNode;
  sentence?: RuleSentence;
  collapsible?: boolean;
  targets?: RuleTarget[];
  disabled?: boolean;
  className?: string;
};

export const RuleBuilder = ({
  source,
  sourceValues,
  defaultValue,
  onChange,
  maxDepth,
  labels,
  valueLabels,
  operatorLabels,
  decoration,
  narrowing,
  sentence,
  collapsible,
  targets,
  disabled = false,
  className,
}: RuleBuilderProps) => {
  const isSentence = Boolean(sentence);
  const seedValue = useMemo(
    () => (isSentence && defaultValue ? asGroupRoot(defaultValue) : defaultValue),
    [isSentence, defaultValue],
  );
  const orderedSource = useMemo(
    () => sourceWithDecoratedFieldOrder(source, decoration),
    [source, decoration],
  );

  const { root, value, setCondition } = useRuleBuilder({
    source: orderedSource,
    sourceValues,
    maxDepth,
    labels,
    valueLabels,
    decoration,
    targets,
    defaultValue: seedValue,
    onChange,
  });

  const scope = useMemo<RuleBuilderScope>(() => {
    const rootContainerLabel = (decoration as { rootContainer?: { label?: string } } | undefined)
      ?.rootContainer?.label;
    const modelDecor = decoration?.labels?.models?.[source.model];
    const rootLabel = rootContainerLabel ?? modelDecor?.label ?? source.model;
    return {
      groups: facetGroupsOfDecoration(decoration, rootLabel),
      rootLabel,
      rootIcon: modelDecor?.icon,
      sentence: isSentence,
      sourceValues,
      source,
      operatorLabels,
      decoration,
      collapsible,
    };
  }, [decoration, source, isSentence, sourceValues, operatorLabels, collapsible]);
  const tree = useMemo<RuleBuilderTree>(() => ({ value, setCondition }), [value, setCondition]);

  return (
    <RuleBuilderScopeContext.Provider value={scope}>
      <RuleBuilderTreeContext.Provider value={tree}>
        <div
          data-slot="rule-builder"
          inert={disabled}
          aria-disabled={disabled || undefined}
          className={cn('space-y-3', disabled && 'opacity-60', className)}
        >
          {narrowing ? (
            <Badge variant="outline" data-slot="rule-narrowing" className="gap-1.5 font-normal">
              <span className="text-muted-foreground">Authoring within:</span>
              <span>{narrowing}</span>
            </Badge>
          ) : null}
          {sentence && root.kind === 'group' ? (
            <RuleSentenceRoot root={root} sentence={sentence} />
          ) : (
            <RuleNode node={root} />
          )}
        </div>
      </RuleBuilderTreeContext.Provider>
    </RuleBuilderScopeContext.Provider>
  );
};
