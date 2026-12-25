/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, test } from 'bun:test';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { ErrorBoundary, RouteError } from '@template/ui/components/utility/ErrorBoundary';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

test.each([
  ['the layout refuses to open', 'layout', false],
  ['the page refuses to open', 'page', true],
  ['the page crashes while drawing', 'drawing', true],
])('when %s, "Try again" keeps the error until the cause is gone, then shows the page', async (_case, failingPart, isMenuKept) => {
  let isFailing = true;
  const failIn = (part: string) => {
    if (isFailing && part === failingPart) throw new Error('The server is away');
  };
  const root = createRootRoute({ errorComponent: RouteError });
  const layout = createRoute({
    getParentRoute: () => root,
    id: 'layout',
    beforeLoad: () => failIn('layout'),
    errorComponent: RouteError,
    component: () => (
      <>
        <nav>Menu</nav>
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </>
    ),
  });
  const page = createRoute({
    getParentRoute: () => layout,
    path: '/',
    beforeLoad: () => failIn('page'),
    component: () => {
      failIn('drawing');
      return <p>Dashboard</p>;
    },
  });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([page])]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  const tryAgain = async () =>
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

  render(<RouterProvider router={router} />);
  await screen.findByText('The server is away');
  expect(Boolean(screen.queryByText('Menu'))).toBe(isMenuKept);

  await tryAgain();
  await screen.findByText('The server is away');

  isFailing = false;
  await tryAgain();
  await screen.findByText('Dashboard');
  expect(screen.queryByRole('alert')).toBeNull();
});
