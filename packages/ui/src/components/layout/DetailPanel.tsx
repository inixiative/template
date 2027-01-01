/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';

export type DetailPanelProps = {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  split?: React.ReactNode;
  className?: string;
};

export const DetailPanel = ({ header, footer, children, split, className }: DetailPanelProps) => {
  return (
    <div className={cn('flex h-full min-w-0 flex-col overflow-hidden', className)}>
      {header && <div className="shrink-0 border-b bg-background">{header}</div>}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', split && 'w-1/2')}>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer && <div className="shrink-0 border-t bg-background">{footer}</div>}
        </div>
        {split && (
          <div className="w-1/2 min-w-0 overflow-y-auto border-l bg-background">{split}</div>
        )}
      </div>
    </div>
  );
};
