/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { LensFieldPicker } from '@template/ui/components/rules/LensFieldPicker';
import {
  type EmailVariableRow,
  useEmailVariableScope,
} from '@template/ui/hooks/email/useEmailVariableScope';

export type EmailVariablePickerProps = {
  source: RuleBuilderSource;
  decoration: Decoration;
  onInsert: (snippet: string) => void;
};

export const EmailVariablePicker = ({ source, decoration, onInsert }: EmailVariablePickerProps) => {
  const scope = useEmailVariableScope(source);
  if (!scope.view) return null;
  const pick = (row: EmailVariableRow) => {
    if (row.type === 'loop') return scope.enter(row.loop);
    onInsert(row.snippet);
  };
  return (
    <LensFieldPicker
      view={scope.view}
      at={scope.frames.at(-1)?.loop.at}
      labels={decoration.labels}
      rows={scope.rows}
      onPick={pick}
      onBack={scope.leave}
    />
  );
};
