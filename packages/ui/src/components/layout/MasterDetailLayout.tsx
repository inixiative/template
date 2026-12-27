/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { useBreakpoint } from '@template/ui/hooks/useMediaQuery';
import { cn } from '@template/ui/lib/utils';

type Breakpoint = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export type MasterDetailLayoutProps = {
  master?: React.ReactNode;
  detail: React.ReactNode;
  masterClassName?: string;
  stackBelow?: Breakpoint;
  className?: string;
};

type MasterDetailFrameProps = Omit<MasterDetailLayoutProps, 'stackBelow'> & {
  isStacked: boolean;
};

const MasterDetailFrame = ({
  master,
  detail,
  masterClassName = 'w-[30%]',
  isStacked,
  className,
}: MasterDetailFrameProps) => (
  <div className={cn('flex h-full min-w-0 flex-col', className)}>
    <div className={cn('flex min-h-0 min-w-0 flex-1', isStacked ? 'flex-col' : 'flex-row')}>
      {master && (
        <div
          className={cn(
            'shrink-0',
            isStacked
              ? 'overflow-x-auto border-b'
              : cn('overflow-y-auto border-r', masterClassName),
          )}
        >
          {master}
        </div>
      )}
      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', !master && 'w-full')}>
        <div className="min-w-0 flex-1 overflow-y-auto">{detail}</div>
      </div>
    </div>
  </div>
);

const ResponsiveMasterDetailLayout = ({
  stackBelow,
  ...props
}: Omit<MasterDetailLayoutProps, 'stackBelow'> & { stackBelow: Breakpoint }) => {
  const isAtLeastBreakpoint = useBreakpoint(stackBelow);
  return <MasterDetailFrame {...props} isStacked={!isAtLeastBreakpoint} />;
};

export const MasterDetailLayout = ({ stackBelow, ...props }: MasterDetailLayoutProps) =>
  stackBelow ? (
    <ResponsiveMasterDetailLayout stackBelow={stackBelow} {...props} />
  ) : (
    <MasterDetailFrame {...props} isStacked={false} />
  );
