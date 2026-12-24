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
  RouterProvider,
} from '@tanstack/react-router';
import type { MeReadResponse } from '@template/sdk';
import {
  parseRoutingSearchParams,
  syncStoreFromSearchParams,
} from '@template/ui/hooks/useSyncTenantContextWithUrlAndAuthorizeRoute/querySync';
import { fetchAndHydrateMe } from '@template/ui/lib/auth/fetchAndHydrateMe';
import { setToken } from '@template/ui/lib/auth/token';
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
import { useAppStore } from '@template/ui/store';
import { cleanup, render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

type Handler = (request: Request, url: URL) => Response | Promise<Response>;
type Routes = Record<string, Handler>;
type Options = {
  actor: { me: MeReadResponse['data'] };
  path: string;
  routes: Routes;
};
type Controls = { client: QueryClient; routes: Routes };
export type PageRun = (controls: Controls) => Promise<void>;
const makeStorageRestorer = (storage: Storage) => {
  const items = new Map<string, string>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key !== null) items.set(key, storage.getItem(key) ?? '');
  }
  return () => {
    storage.clear();
    for (const [key, value] of items) storage.setItem(key, value);
  };
};

const interceptRequests = (actor: Options['actor'], routes: Routes) => {
  const errors: unknown[] = [];
  let pending = 0;
  const origin = new URL(import.meta.env.VITE_API_URL || 'http://localhost:8000').origin;
  const intercept = async (input: RequestInfo | URL, init?: RequestInit) => {
    pending++;
    try {
      const request = input instanceof Request && !init ? input : new Request(input, init);
      const target = new URL(request.url);
      const key = `${request.method} ${target.pathname}`;
      if (target.origin !== origin) throw new Error(`Unexpected request origin for ${key}`);
      if (key === 'GET /api/v1/me')
        return Response.json({ data: actor.me } satisfies MeReadResponse);
      const handler = routes[key];
      if (!handler) throw new Error(`Unexpected request ${key}`);
      return await handler(request, target);
    } catch (error) {
      errors.push(error);
      throw error;
    } finally {
      pending--;
    }
  };
  const spy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
  return { errors, spy, pending: () => pending };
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
  const restoreLocal = makeStorageRestorer(localStorage);
  const restoreSession = makeStorageRestorer(sessionStorage);
  const { errors, spy, pending } = interceptRequests(actor, routes);
  let client: QueryClient | undefined;
  openPath = path;
  try {
    localStorage.clear();
    sessionStorage.clear();
    happyDOM.setURL(new URL(path, 'http://localhost').href);
    window.history.replaceState(null, '');
    useAppStore.setState(useAppStore.getInitialState(), true);
    useAppStore.getState().permissions.clear();
    client = createAppQueryClient();
    const defaults = client.getDefaultOptions();
    client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retry: false } });
    await hydrateActor();
    const router = createRouter({
      routeTree: createRootRoute({ component: () => page }),
      history: createMemoryHistory({ initialEntries: [path] }),
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await run({ client, routes });
  } catch (error) {
    if (!errors.includes(error)) errors.push(error);
  }
  try {
    cleanup();
    await client?.cancelQueries();
    await waitFor(() => {
      if (pending()) throw new Error('A page request did not settle');
      if (client?.isMutating()) throw new Error('A page mutation did not settle');
    });
  } catch (error) {
    errors.push(error);
  }
  try {
    client?.clear();
    useAppStore.setState(previous, true);
    if (previousRouter) Object.defineProperty(window, '__TSR_ROUTER__', previousRouter);
    else Reflect.deleteProperty(window, '__TSR_ROUTER__');
    happyDOM.setURL(url);
    window.history.replaceState(state, '');
    restoreLocal();
    restoreSession();
  } finally {
    spy.mockRestore();
    openPath = null;
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Page scenario failed');
};
