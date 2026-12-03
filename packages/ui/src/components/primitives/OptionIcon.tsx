/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';

export type OptionIconProps = {
  icon: string;
  label: string;
  className?: string;
};

export const OptionIcon = ({ icon, label, className }: OptionIconProps) => {
  if (icon.startsWith('/') || icon.startsWith('http'))
    return (
      <img src={icon} alt={label} className={cn('size-4 shrink-0 object-contain', className)} />
    );
  if (icon.includes(':'))
    return <Icon icon={icon} aria-hidden="true" className={cn('size-4 shrink-0', className)} />;
  return (
    <span aria-hidden="true" className={cn('shrink-0', className)}>
      {icon}
    </span>
  );
};
