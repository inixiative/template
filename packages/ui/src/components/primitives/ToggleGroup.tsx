/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';
import { createContext, useContext } from 'react';

type ToggleGroupSize = 'sm' | 'default';

type ToggleGroupState = {
  value: string;
  onValueChange: (value: string) => void;
  size: ToggleGroupSize;
  isFullWidth: boolean;
  disabled: boolean;
};

const ToggleGroupContext = createContext<ToggleGroupState | null>(null);

export type ToggleGroupProps<TValue extends string = string> = {
  value: TValue;
  onValueChange: (value: TValue) => void;
  children: React.ReactNode;
  size?: ToggleGroupSize;
  width?: 'auto' | 'full';
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  show?: boolean | (() => boolean);
};

export const ToggleGroup = <TValue extends string>({
  value,
  onValueChange,
  children,
  size = 'default',
  width = 'auto',
  disabled = false,
  className,
  'aria-label': ariaLabel,
  show = true,
}: ToggleGroupProps<TValue>) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <ToggleGroupContext.Provider
      value={{
        value,
        onValueChange: (next: string) => onValueChange(next as TValue),
        size,
        isFullWidth: width === 'full',
        disabled,
      }}
    >
      <fieldset
        aria-label={ariaLabel}
        data-slot="toggle-group"
        className={cn(
          'm-0 inline-flex min-w-0 items-center gap-1 rounded-lg border-0 bg-muted p-1',
          width === 'full' && 'flex w-full',
          className,
        )}
      >
        {children}
      </fieldset>
    </ToggleGroupContext.Provider>
  );
};

export type ToggleGroupItemProps = {
  value: string;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
};

export const ToggleGroupItem = ({
  value,
  children,
  disabled,
  className,
  'aria-label': ariaLabel,
}: ToggleGroupItemProps) => {
  const group = useContext(ToggleGroupContext);
  if (!group) throw new Error('ToggleGroupItem must be rendered inside a ToggleGroup');
  const isPressed = group.value === value;

  return (
    <button
      type="button"
      data-slot="toggle-group-item"
      aria-pressed={isPressed}
      aria-label={ariaLabel}
      disabled={disabled || group.disabled}
      onClick={() => group.onValueChange(value)}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'disabled:pointer-events-none disabled:opacity-50',
        group.size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3 text-sm',
        group.isFullWidth && 'flex-1',
        isPressed
          ? 'bg-background text-foreground shadow-sm'
          : 'text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      {children}
    </button>
  );
};
