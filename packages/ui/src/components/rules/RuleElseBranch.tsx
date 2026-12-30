/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Button } from '@template/ui/components/primitives/Button';
import type { ReactNode } from 'react';

export type RuleElseBranchProps = {
  children?: ReactNode;
  addElse?: () => void;
  removeElse?: () => void;
};

export const RuleElseBranch = ({ children, addElse, removeElse }: RuleElseBranchProps) => (
  <>
    {children ? (
      <>
        <span className="text-sm font-medium">otherwise</span>
        {children}
      </>
    ) : null}
    {addElse ? (
      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={addElse}>
        + Otherwise
      </Button>
    ) : null}
    {removeElse ? (
      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={removeElse}>
        Remove otherwise
      </Button>
    ) : null}
  </>
);
