/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';

export type DetailPanelProps = {
  header?: React.ReactNode;
  children: React.ReactNode;
  split?: React.ReactNode;
  className?: string;
};

export const DetailPanel = ({ header, children, split, className }: DetailPanelProps) => {
  return (
    <div className={cn('flex h-full min-w-0 flex-col overflow-hidden', className)}>
      {header && <div className="shrink-0 border-b bg-background">{header}</div>}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className={cn('min-w-0 flex-1 overflow-y-auto', split && 'w-1/2')}>{children}</div>
        {split && (
          <div className="w-1/2 min-w-0 overflow-y-auto border-l bg-background">{split}</div>
        )}
      </div>
    </div>
  );
};
