/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';
import * as ResizablePrimitive from 'react-resizable-panels';

export type ResizablePanelGroupProps = ResizablePrimitive.GroupProps & {
  layoutStorageKey?: string;
};

const StoredLayoutPanelGroup = ({
  layoutStorageKey,
  ...props
}: ResizablePrimitive.GroupProps & { layoutStorageKey: string }) => {
  const { defaultLayout, onLayoutChanged } = ResizablePrimitive.useDefaultLayout({
    id: layoutStorageKey,
  });
  return (
    <ResizablePanelGroup
      {...props}
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
    />
  );
};

export const ResizablePanelGroup = ({
  layoutStorageKey,
  className,
  ...props
}: ResizablePanelGroupProps) => {
  if (layoutStorageKey) {
    return (
      <StoredLayoutPanelGroup
        layoutStorageKey={layoutStorageKey}
        className={className}
        {...props}
      />
    );
  }
  return (
    <ResizablePrimitive.Group
      data-slot="resizable-panel-group"
      className={cn('flex h-full w-full aria-[orientation=vertical]:flex-col', className)}
      {...props}
    />
  );
};

export type ResizablePanelProps = ResizablePrimitive.PanelProps;

export const ResizablePanel = (props: ResizablePanelProps) => (
  <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} />
);

export type ResizableHandleProps = ResizablePrimitive.SeparatorProps & {
  withHandle?: boolean;
};

export const ResizableHandle = ({ withHandle, className, ...props }: ResizableHandleProps) => (
  <ResizablePrimitive.Separator
    data-slot="resizable-handle"
    className={cn(
      'relative flex w-px items-center justify-center bg-border',
      'after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2',
      'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1',
      'aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full',
      'aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-1',
      'aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0',
      'aria-[orientation=horizontal]:after:-translate-y-1/2',
      '[&[aria-orientation=horizontal]>div]:rotate-90',
      className,
    )}
    {...props}
  >
    {withHandle ? (
      <div className="z-10 flex h-4 w-3 items-center justify-center rounded-sm border bg-border">
        <Icon icon="lucide:grip-vertical" aria-hidden="true" className="h-2.5 w-2.5" />
      </div>
    ) : null}
  </ResizablePrimitive.Separator>
);
