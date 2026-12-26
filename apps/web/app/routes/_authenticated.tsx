/**
 * @atlas
 * @kind page
 * @uses primitive:ui
 */
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { AppShell, ErrorBoundary, RouteError, Unauthorized } from '@template/ui/components';
import { redirectToLoginUnlessAuthenticated } from '@template/ui/guards';
import { useSyncTenantContextWithUrlAndAuthorizeRoute } from '@template/ui/hooks';
import { EmailDraftsProvider } from '@template/ui/hooks/email/EmailDraftsProvider';
import { MasterDataPrefetcher } from '@template/ui/lib';

const AuthenticatedLayout = () => {
  const { isAuthorized } = useSyncTenantContextWithUrlAndAuthorizeRoute();

  return (
    <AppShell>
      <MasterDataPrefetcher />
      <EmailDraftsProvider>
        <ErrorBoundary>{isAuthorized ? <Outlet /> : <Unauthorized />}</ErrorBoundary>
      </EmailDraftsProvider>
    </AppShell>
  );
};

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: (ctx) => redirectToLoginUnlessAuthenticated(ctx),
  component: AuthenticatedLayout,
  errorComponent: RouteError,
});
