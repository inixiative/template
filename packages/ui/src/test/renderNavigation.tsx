/**
 * @atlas
 * @partOf primitive:ui
 */
import { onTestFinished } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  type RouteComponent,
  RouterProvider,
} from '@tanstack/react-router';
import type { NavConfig } from '@template/ui/components/layout/navigationTypes';
import { Sidebar } from '@template/ui/components/layout/Sidebar';
import { useRegisterNavigation } from '@template/ui/hooks/useRegisterNavigation';
import { MASTER_DATA_QUERIES } from '@template/ui/lib/masterData/registry';
import { cleanup, render } from '@testing-library/react';

export const renderNavigation = async (config: NavConfig, Layout: RouteComponent = Sidebar) => {
  onTestFinished(cleanup);
  const client = new QueryClient();
  for (const query of Object.values(MASTER_DATA_QUERIES)) client.setQueryData(query.queryKey, {});

  const root = createRootRoute({
    component: () => {
      useRegisterNavigation(config);
      return <Layout />;
    },
  });
  const dashboard = createRoute({
    getParentRoute: () => root,
    path: '/dashboard',
    component: () => <h1>Dashboard content</h1>,
  });
  const router = createRouter({
    routeTree: root.addChildren([dashboard]),
    history: createMemoryHistory({ initialEntries: ['/dashboard'] }),
  });
  await router.load();
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
};
