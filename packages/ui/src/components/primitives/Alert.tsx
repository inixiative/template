/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { BadgeTone } from '@template/ui/components/primitives/Badge';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

const alertToneClassNames: Record<BadgeTone, string> = {
  primary:
    'border-[hsl(var(--primary)/0.3)] bg-[hsl(var(--primary)/0.1)] text-[hsl(var(--primary))]',
  tertiary:
    'border-[hsl(var(--tertiary)/0.3)] bg-[hsl(var(--tertiary)/0.1)] text-[hsl(var(--tertiary))]',
  quaternary:
    'border-[hsl(var(--quaternary)/0.3)] bg-[hsl(var(--quaternary)/0.1)] text-[hsl(var(--quaternary))]',
  success:
    'border-[hsl(var(--success)/0.3)] bg-[hsl(var(--success)/0.1)] text-[hsl(var(--success-4))]',
  warning:
    'border-[hsl(var(--warning)/0.3)] bg-[hsl(var(--warning)/0.1)] text-[hsl(var(--warning-4))]',
  destructive:
    'border-[hsl(var(--destructive)/0.3)] bg-[hsl(var(--destructive)/0.1)] text-[hsl(var(--error-4))]',
  muted:
    'border-[hsl(var(--muted-foreground)/0.3)] bg-[hsl(var(--muted-foreground)/0.08)] text-[hsl(var(--muted-foreground))]',
};

export type AlertProps = React.HTMLAttributes<HTMLDivElement> & {
  tone?: BadgeTone;
  show?: boolean | (() => boolean);
};

export const Alert = ({ tone, show = true, className, children, ...props }: AlertProps) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <div
      role="alert"
      data-slot="alert"
      className={cn(
        'grid w-full gap-1 rounded-md border p-3 text-sm',
        tone ? alertToneClassNames[tone] : 'bg-card text-card-foreground',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
};

export const AlertTitle = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div data-slot="alert-title" className={cn('font-medium', className)} {...props} />
);

export const AlertDescription = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div data-slot="alert-description" className={cn('text-sm opacity-90', className)} {...props} />
);
