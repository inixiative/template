/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';

const spinnerSizeClassNames = {
  sm: 'h-3.5 w-3.5',
  default: 'h-4 w-4',
  lg: 'h-6 w-6',
};

export type SpinnerProps = {
  size?: keyof typeof spinnerSizeClassNames;
  label?: string;
  className?: string;
  show?: boolean | (() => boolean);
};

export const Spinner = ({
  size = 'default',
  label = 'Loading',
  className,
  show = true,
}: SpinnerProps) => {
  const shouldShow = typeof show === 'function' ? show() : show;
  if (!shouldShow) return null;

  return (
    <span
      role="status"
      aria-label={label}
      data-slot="spinner"
      className={cn('inline-flex shrink-0 text-muted-foreground', className)}
    >
      <Icon
        icon="lucide:loader-2"
        aria-hidden="true"
        className={cn('animate-spin', spinnerSizeClassNames[size])}
      />
    </span>
  );
};
