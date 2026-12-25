/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, test } from 'bun:test';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { ErrorBoundary, RouteError } from '@template/ui/components/utility/ErrorBoundary';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

afterEach(cleanup);

const renderRoute = (options: { beforeLoad?: () => void; component: () => ReactNode }) =>
  render(
    <RouterProvider
      router={createRouter({
        routeTree: createRootRoute({ errorComponent: RouteError, ...options }),
        history: createMemoryHistory({ initialEntries: ['/'] }),
      })}
    />,
  );

const tryAgain = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

test('a page that failed before it opened opens after "Try again"', async () => {
  let isFailing = true;
  renderRoute({
    beforeLoad: () => {
      if (isFailing) throw new Error('The server is away');
    },
    component: () => <p>Dashboard</p>,
  });

  await screen.findByText('The server is away');
  await tryAgain();
  await screen.findByText('The server is away');

  isFailing = false;
  await tryAgain();
  await screen.findByText('Dashboard');
});

test('a page that crashed while drawing is drawn again after "Try again", inside its layout', async () => {
  let isFailing = true;
  const Page = () => {
    if (isFailing) throw new Error('Cannot draw');
    return <p>Dashboard</p>;
  };
  renderRoute({
    component: () => (
      <>
        <nav>Menu</nav>
        <ErrorBoundary>
          <Page />
        </ErrorBoundary>
      </>
    ),
  });

  await screen.findByText('Cannot draw');
  screen.getByText('Menu');

  isFailing = false;
  await tryAgain();
  await screen.findByText('Dashboard');
});
