/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValidationIssue } from '@inixiative/json-rules';

export type ValidationIssuesProps = {
  issues: readonly ValidationIssue[];
};

export const ValidationIssues = ({ issues }: ValidationIssuesProps) => {
  if (issues.length === 0) return null;
  return (
    <div data-slot="validation-issues" role="alert">
      <ul className="flex flex-col gap-1 text-xs text-destructive">
        {issues.map((issue) => (
          <li key={`${issue.path}:${issue.code}:${issue.message}`}>{issue.message}</li>
        ))}
      </ul>
    </div>
  );
};
