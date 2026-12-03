/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type TooltipProps = {
  children: React.ReactNode;
  placement?: Ariakit.TooltipProviderProps['placement'];
  showTimeout?: number;
};

export const Tooltip = ({ children, placement = 'top', showTimeout = 300 }: TooltipProps) => (
  <Ariakit.TooltipProvider placement={placement} showTimeout={showTimeout}>
    {children}
  </Ariakit.TooltipProvider>
);

export type TooltipTriggerProps = Ariakit.TooltipAnchorProps;

export const TooltipTrigger = ({ className, ...props }: TooltipTriggerProps) => (
  <Ariakit.TooltipAnchor data-slot="tooltip-trigger" className={className} {...props} />
);

export type TooltipContentProps = {
  children: React.ReactNode;
  className?: string;
  hasArrow?: boolean;
};

export const TooltipContent = ({ children, className, hasArrow = true }: TooltipContentProps) => (
  <Ariakit.Tooltip
    data-slot="tooltip-content"
    gutter={6}
    className={cn(
      'z-50 max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-md',
      'data-[enter]:animate-in data-[leave]:animate-out data-[leave]:fade-out-0 data-[enter]:fade-in-0',
      className,
    )}
  >
    {hasArrow ? <Ariakit.TooltipArrow className="[&_svg]:fill-foreground" /> : null}
    {children}
  </Ariakit.Tooltip>
);
