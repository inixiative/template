/**
 * @atlas
 * @kind page
 * @partOf superadmin
 * @uses primitive:ui
 */
import { createFileRoute, Outlet } from '@tanstack/react-router';
import { AppShell, ErrorBoundary, RouteError, Unauthorized } from '@template/ui/components';
import { redirectToLoginUnlessAuthenticated } from '@template/ui/guards';
import { MasterDataPrefetcher } from '@template/ui/lib';
import { useAppStore } from '@template/ui/store';

const AuthenticatedLayout = () => {
  const permix = useAppStore((state) => state.permissions.permix);
  const isSuperadmin = permix.isSuperadmin?.() ?? false;

  if (!isSuperadmin) {
    return <Unauthorized />;
  }

  return (
    <AppShell lockedContext={true} showSpoofControls={false}>
      <MasterDataPrefetcher />
      <ErrorBoundary>
        <Outlet />
      </ErrorBoundary>
    </AppShell>
  );
};

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: (ctx) => redirectToLoginUnlessAuthenticated(ctx),
  component: AuthenticatedLayout,
  errorComponent: ({ error }) => <RouteError error={error} />,
});
