/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import * as Ariakit from '@ariakit/react';
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type CollapsibleProps = {
  children: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  show?: boolean | (() => boolean);
};

export const Collapsible = ({
  children,
  open,
  defaultOpen,
  onOpenChange,
  className,
  show = true,
}: CollapsibleProps) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <Ariakit.DisclosureProvider open={open} defaultOpen={defaultOpen} setOpen={onOpenChange}>
      <div data-slot="collapsible" className={className}>
        {children}
      </div>
    </Ariakit.DisclosureProvider>
  );
};

export type CollapsibleTriggerProps = {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  hasChevron?: boolean;
};

export const CollapsibleTrigger = ({
  children,
  className,
  disabled,
  hasChevron = true,
}: CollapsibleTriggerProps) => (
  <Ariakit.Disclosure
    data-slot="collapsible-trigger"
    disabled={disabled}
    className={cn(
      'group flex w-full cursor-pointer items-center gap-2 py-2 text-left text-sm font-medium',
      'disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
  >
    {hasChevron ? (
      <Icon
        icon="lucide:chevron-right"
        aria-hidden="true"
        className="h-4 w-4 shrink-0 transition-transform group-aria-expanded:rotate-90"
      />
    ) : null}
    {children}
  </Ariakit.Disclosure>
);

export type CollapsibleContentProps = {
  children: React.ReactNode;
  className?: string;
};

export const CollapsibleContent = ({ children, className }: CollapsibleContentProps) => (
  <Ariakit.DisclosureContent data-slot="collapsible-content" className={className}>
    {children}
  </Ariakit.DisclosureContent>
);
