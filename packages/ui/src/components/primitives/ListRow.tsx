/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type * as React from 'react';

export type ListRowProps = {
  name: React.ReactNode;
  badges?: React.ReactNode;
  secondary?: React.ReactNode;
  actions?: React.ReactNode;
  details?: React.ReactNode;
  testId?: string;
};

export const ListRow = ({ name, badges, secondary, actions, details, testId }: ListRowProps) => (
  <li className="px-4 py-3 text-sm" data-testid={testId}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 truncate font-medium">{name}</span>
          {badges}
        </div>
        {secondary === undefined || secondary === null ? null : (
          <div className="truncate text-xs text-muted-foreground">{secondary}</div>
        )}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
    {details}
  </li>
);
