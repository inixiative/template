/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { type ConfirmableClick, useConfirmedClick } from '@template/ui/hooks/useConfirmedClick';
import { cn } from '@template/ui/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit } from 'es-toolkit';
import * as React from 'react';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline: 'border border-input bg-background hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-md px-3',
        lg: 'h-11 rounded-md px-8',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export type ButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> &
  VariantProps<typeof buttonVariants> &
  ConfirmableClick & {
    show?: boolean | (() => boolean);
    disabledText?: string;
  };

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, show = true, disabledText, disabled, children, ...props }, ref) => {
    const handleClick = useConfirmedClick(props);
    const shouldShow = typeof show === 'function' ? show() : show;
    if (!shouldShow) return null;

    const isDisabled = disabled || !!disabledText;
    const displayText = isDisabled && disabledText ? disabledText : children;

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={isDisabled}
        {...omit(props, ['confirmation', 'onClick'])}
        onClick={handleClick}
      >
        {displayText}
      </button>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
