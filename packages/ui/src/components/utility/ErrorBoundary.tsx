/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { CatchBoundary, useLocation } from '@tanstack/react-router';
import { ErrorCard } from '@template/ui/components/utility/ErrorCard';
import { reportBrowserError } from '@template/ui/lib/browserTelemetry';
import type { ComponentProps, ReactNode } from 'react';

export const RouteError = (props: ComponentProps<typeof ErrorCard>) => (
  <div className="p-8">
    <ErrorCard {...props} />
  </div>
);

export const ErrorBoundary = ({ children }: { children: ReactNode }) => {
  const href = useLocation({ select: (location) => location.href });
  return (
    <CatchBoundary
      getResetKey={() => href}
      errorComponent={RouteError}
      onCatch={reportBrowserError}
    >
      {children}
    </CatchBoundary>
  );
};
