/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { cn } from '@template/ui/lib/utils';

export type SeparatorProps = {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
  show?: boolean | (() => boolean);
};

export const Separator = ({
  orientation = 'horizontal',
  className,
  show = true,
}: SeparatorProps) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <Ariakit.Separator
      data-slot="separator"
      orientation={orientation}
      className={cn(
        'shrink-0 border-0 bg-border',
        orientation === 'horizontal' ? 'h-px w-full' : 'w-px self-stretch',
        className,
      )}
    />
  );
};
