/**
 * @atlas
 * @kind component, componentShell
 * @partOf primitive:ui
 * @uses none
 */
import { CatchBoundary, useLocation, useRouter } from '@tanstack/react-router';
import { ErrorCard } from '@template/ui/components/utility/ErrorCard';
import type { ComponentProps, ReactNode } from 'react';

export const RouteError = ({ reset, ...props }: ComponentProps<typeof ErrorCard>) => {
  const router = useRouter();
  const handleTryAgain = async () => {
    // why: redrawing before the routes have reloaded throws the old error again, and nothing clears it.
    await router.invalidate();
    reset?.();
  };
  return (
    <div className="p-8">
      <ErrorCard {...props} reset={handleTryAgain} />
    </div>
  );
};

export const ErrorBoundary = ({ children }: { children: ReactNode }) => {
  const href = useLocation({ select: (location) => location.href });
  return (
    <CatchBoundary getResetKey={() => href} errorComponent={RouteError}>
      {children}
    </CatchBoundary>
  );
};
