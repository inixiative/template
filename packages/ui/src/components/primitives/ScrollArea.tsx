/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type ScrollAreaProps = React.HTMLAttributes<HTMLDivElement> & {
  orientation?: 'vertical' | 'horizontal' | 'both';
  show?: boolean | (() => boolean);
};

const scrollAreaOrientationClassNames = {
  vertical: 'overflow-y-auto overflow-x-hidden',
  horizontal: 'overflow-x-auto overflow-y-hidden',
  both: 'overflow-auto',
};

export const ScrollArea = ({
  orientation = 'vertical',
  show = true,
  className,
  ...props
}: ScrollAreaProps) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <div
      data-slot="scroll-area"
      className={cn(
        'relative min-h-0 overscroll-contain [scrollbar-width:thin]',
        scrollAreaOrientationClassNames[orientation],
        className,
      )}
      {...props}
    />
  );
};
