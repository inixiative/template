/**
 * @atlas
 * @kind page
 * @partOf superadmin
 * @uses primitive:ui
 */
import { createRootRoute, Outlet } from '@tanstack/react-router';
import {
  ConfirmationModal,
  FlowBanner,
  RootNotFound,
  RouteError,
  Toaster,
} from '@template/ui/components';
import {
  useApiWebsocket,
  useApplyThemeClassToDocument,
  useDocumentTitleAndDescription,
  useRegisterNavigation,
  useThemePersistence,
} from '@template/ui/hooks';
import { useAppStore } from '@template/ui/store';
import { navConfig } from '#/config/nav';

const RootComponent = () => {
  const theme = useAppStore((state) => state.ui.theme);

  useRegisterNavigation(navConfig);
  useDocumentTitleAndDescription();
  useThemePersistence();
  useApiWebsocket();
  useApplyThemeClassToDocument(theme);

  return (
    <>
      <Toaster />
      <ConfirmationModal />
      <FlowBanner />
      <Outlet />
    </>
  );
};

export const Route = createRootRoute({
  component: RootComponent,
  notFoundComponent: () => <RootNotFound />,
  errorComponent: ({ error }) => <RouteError error={error} />,
});
