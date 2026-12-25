/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { spyOn } from 'bun:test';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  ErrorComponent,
  RouterProvider,
} from '@tanstack/react-router';
import type { MeReadResponse } from '@template/sdk';
import { ConfirmationProvider } from '@template/ui/components/confirmation/ConfirmationProvider';
import {
  parseRoutingSearchParams,
  syncStoreFromSearchParams,
} from '@template/ui/hooks/useSyncTenantContextWithUrlAndAuthorizeRoute/querySync';
import { fetchAndHydrateMe } from '@template/ui/lib/auth/fetchAndHydrateMe';
import { setToken } from '@template/ui/lib/auth/token';
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
import { toast } from '@template/ui/lib/toast';
import { useAppStore } from '@template/ui/store';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { cleanup, render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

type Handler = (request: Request, url: URL) => Response | Promise<Response>;
type Routes = Record<string, Handler>;
type Options = {
  actor: { me: MeReadResponse['data'] };
  path: string;
  routes: Routes;
};
export type PageRun = (controls: { queryClient: QueryClient }) => Promise<void>;

const interceptRequests = (routes: Routes, errors: Set<unknown>) => {
  let pending = 0;
  const origin = new URL(import.meta.env.VITE_API_URL || 'http://localhost:8000').origin;
  const intercept = async (input: RequestInfo | URL, init?: RequestInit) => {
    pending++;
    try {
      const request = new Request(input, init);
      const target = new URL(request.url);
      const key = `${request.method} ${target.pathname}`;
      if (target.origin !== origin) throw new Error(`Unexpected request origin for ${key}`);
      const handler = routes[key];
      if (!handler) throw new Error(`Unexpected request ${key}`);
      return await handler(request, target);
    } catch (error) {
      errors.add(error);
      throw error;
    } finally {
      pending--;
    }
  };
  const spy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
  return { spy, pending: () => pending };
};

const hydrateActor = async () => {
  setToken('test-actor', new Date(Date.now() + 60000));
  await fetchAndHydrateMe(useAppStore.setState, useAppStore.getState);
  const { tenant, auth } = useAppStore.getState();
  tenant.switchToUserContext();
  const searchParams = parseRoutingSearchParams(window.location.search);
  syncStoreFromSearchParams({ searchParams, tenant, auth });
  const { context } = useAppStore.getState().tenant;
  if (
    (searchParams.organizationId && context.organization?.id !== searchParams.organizationId) ||
    (searchParams.spaceId && context.space?.id !== searchParams.spaceId)
  )
    throw new Error('Actor cannot enter the requested tenant');
};

let openPath: string | null = null;
export const withPage = async (
  page: ReactElement,
  { actor, path, routes }: Options,
  run: PageRun,
) => {
  if (openPath)
    throw new Error(
      `The page scenario at ${openPath} is still open. Run scenarios one at a time, and check whether an earlier test timed out.`,
    );
  const previous = useAppStore.getState();
  const { happyDOM } = window as unknown as { happyDOM: { setURL: (url: string) => void } };
  const url = window.location.href;
  const state = window.history.state;
  const previousRouter = Object.getOwnPropertyDescriptor(window, '__TSR_ROUTER__');
  const errors = new Set<unknown>();
  const { spy, pending } = interceptRequests(
    { 'GET /api/v1/me': () => jsonResponse<MeReadResponse>({ data: actor.me }), ...routes },
    errors,
  );
  let queryClient: QueryClient | undefined;
  openPath = path;
  try {
    localStorage.clear();
    sessionStorage.clear();
    happyDOM.setURL(new URL(path, 'http://localhost').href);
    window.history.replaceState(null, '');
    useAppStore.setState(useAppStore.getInitialState(), true);
    queryClient = createAppQueryClient();
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retry: false } });
    await hydrateActor();
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => page,
        errorComponent: ErrorComponent,
        onCatch: (error) => errors.add(error),
      }),
      history: createMemoryHistory({ initialEntries: [path] }),
    });
    await router.load();
    render(
      <QueryClientProvider client={queryClient}>
        <ConfirmationProvider>
          <RouterProvider router={router} />
        </ConfirmationProvider>
      </QueryClientProvider>,
    );
    await run({ queryClient });
  } catch (error) {
    errors.add(error);
  }
  try {
    cleanup();
    await queryClient?.cancelQueries();
    await waitFor(() => {
      if (pending()) throw new Error('A page request did not settle');
      if (queryClient?.isMutating()) throw new Error('A page mutation did not settle');
    });
  } catch (error) {
    errors.add(error);
  }
  try {
    toast.dismiss();
    queryClient?.clear();
    useAppStore.setState(previous, true);
    if (previousRouter) Object.defineProperty(window, '__TSR_ROUTER__', previousRouter);
    else Reflect.deleteProperty(window, '__TSR_ROUTER__');
    happyDOM.setURL(url);
    window.history.replaceState(state, '');
    localStorage.clear();
    sessionStorage.clear();
  } catch (error) {
    errors.add(error);
  } finally {
    spy.mockRestore();
    openPath = null;
  }
  if (errors.size === 1) throw [...errors][0];
  if (errors.size) throw new AggregateError(errors, 'Page scenario failed');
};
