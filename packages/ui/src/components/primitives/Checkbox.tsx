/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';
import type { ComponentProps } from 'react';

type CheckboxProps = Omit<ComponentProps<'input'>, 'type'> & { labelClassName?: string };

export const Checkbox = ({ className, labelClassName, children, ...props }: CheckboxProps) => {
  const control = (
    <input
      {...props}
      type="checkbox"
      className={cn(
        'h-4 w-4 rounded border-input accent-primary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    />
  );
  if (children == null) return control;
  return (
    <label htmlFor={props.id} className={labelClassName}>
      {control}
      {children}
    </label>
  );
};
