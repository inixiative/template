/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type PopoverProps = {
  children: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Ariakit.PopoverProviderProps['placement'];
  show?: boolean | (() => boolean);
};

export const Popover = ({
  children,
  open,
  defaultOpen,
  onOpenChange,
  placement = 'bottom',
  show = true,
}: PopoverProps) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <Ariakit.PopoverProvider
      open={open}
      defaultOpen={defaultOpen}
      setOpen={onOpenChange}
      placement={placement}
    >
      {children}
    </Ariakit.PopoverProvider>
  );
};

export type PopoverTriggerProps = Ariakit.PopoverDisclosureProps;

export const PopoverTrigger = ({ className, ...props }: PopoverTriggerProps) => (
  <Ariakit.PopoverDisclosure data-slot="popover-trigger" className={className} {...props} />
);

export type PopoverContentProps = {
  children: React.ReactNode;
  className?: string;
  'aria-label'?: string;
};

export const PopoverContent = ({
  children,
  className,
  'aria-label': ariaLabel,
}: PopoverContentProps) => (
  <Ariakit.Popover
    data-slot="popover-content"
    gutter={4}
    aria-label={ariaLabel}
    className={cn(
      'z-50 flex w-72 flex-col gap-3 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-md outline-none',
      'data-[enter]:animate-in data-[leave]:animate-out data-[leave]:fade-out-0 data-[enter]:fade-in-0',
      'data-[leave]:zoom-out-95 data-[enter]:zoom-in-95',
      className,
    )}
  >
    {children}
  </Ariakit.Popover>
);
