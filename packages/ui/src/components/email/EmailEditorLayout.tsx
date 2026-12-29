/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import { MasterDetailLayout } from '@template/ui/components/layout/MasterDetailLayout';
import { Card, CardContentSkeleton, SkeletonText } from '@template/ui/components/primitives';
import { useBreakpoint } from '@template/ui/hooks/useMediaQuery';
import { cn } from '@template/ui/lib/utils';

const SKELETON_ROWS = ['first', 'second', 'third'] as const;
const WORKSPACE_HEIGHT = 'h-[max(36rem,calc(100dvh-16rem))]';

export const EMAIL_MJML_TEXTAREA_CLASS =
  'min-h-[16rem] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export type EmailEditorLayoutProps = {
  listAriaLabel: string;
  isLoading?: boolean;
  list?: React.ReactNode;
  detail?: React.ReactNode;
};

export const EmailEditorLayout = ({
  listAriaLabel,
  isLoading = false,
  list,
  detail,
}: EmailEditorLayoutProps) => {
  const isWide = useBreakpoint('xl');
  const listClassName = cn('flex gap-1 p-3', isWide ? 'flex-col' : 'flex-row overflow-x-auto');

  return (
    <Card className="min-w-0 overflow-hidden bg-background">
      <MasterDetailLayout
        className={WORKSPACE_HEIGHT}
        masterClassName="w-60"
        stackBelow="xl"
        master={
          <nav aria-label={listAriaLabel} className={listClassName}>
            {isLoading
              ? SKELETON_ROWS.map((rowKey) => (
                  <div
                    key={rowKey}
                    className="flex shrink-0 flex-col gap-1.5 rounded-md px-3 py-3 text-left"
                  >
                    <SkeletonText width="9rem" />
                    <SkeletonText width="5rem" />
                  </div>
                ))
              : list}
          </nav>
        }
        detail={
          isLoading ? (
            <div className="p-6">
              <CardContentSkeleton />
            </div>
          ) : (
            detail
          )
        }
      />
    </Card>
  );
};
