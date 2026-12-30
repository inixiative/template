import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import type { QueryFunctionContext } from '@tanstack/react-query';
import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';
import { useAppStore } from '@template/ui/store';

type SdkOpts = {
  path?: { id: string };
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  throwOnError?: boolean;
  [key: string]: unknown;
};

describe('apiQueryOptions', () => {
  const initialAuth = useAppStore.getState().auth;

  beforeEach(() => {
    useAppStore.setState((state) => ({
      ...state,
      auth: { ...state.auth, spoofUserEmail: null },
    }));
  });

  afterEach(() => {
    useAppStore.setState((state) => ({ ...state, auth: initialAuth }));
  });

  it('builds queryKey without options and unwraps nested API responses', async () => {
    const sdkFn = mock(async (_opts?: SdkOpts) => ({
      data: {
        data: [{ id: 'row-1' }],
        pagination: { page: 1, pageSize: 20, total: 1 },
      },
      response: new Response(),
    }));

    const options = apiQueryOptions({ fn: sdkFn, queryKey: sdk.me.read.queryKey });
    expect(options.queryKey).toEqual(sdk.me.read.queryKey());

    const result = await options.queryFn({
      queryKey: options.queryKey,
    } as unknown as QueryFunctionContext);

    expect(sdkFn).toHaveBeenCalledTimes(1);
    expect(sdkFn).toHaveBeenCalledWith(expect.objectContaining({ throwOnError: true }));
    expect(result.data).toEqual([{ id: 'row-1' }]);
    expect(result.pagination).toEqual({ page: 1, pageSize: 20, total: 1 });
  });

  it('builds queryKey with options and forwards path/query to sdkFn', async () => {
    const sdkFn = mock(async (opts: SdkOpts) => ({
      data: { data: { id: opts.path?.id ?? '' } },
      response: new Response(),
    }));

    const options = apiQueryOptions(
      { fn: sdkFn, queryKey: sdk.project.read.queryKey },
      { path: { id: 'proj-42' } },
    );
    expect(options.queryKey).toEqual(sdk.project.read.queryKey({ path: { id: 'proj-42' } }));

    const result = await options.queryFn({
      queryKey: options.queryKey,
    } as unknown as QueryFunctionContext);

    expect(sdkFn).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: 'proj-42' }, throwOnError: true }),
    );
    expect(result.data).toEqual({ id: 'proj-42' });
  });

  it('derives static public cache options automatically from static sdk leaves only', () => {
    const staticQuery = apiQueryOptions(sdk.authProvider.readMany);
    expect(staticQuery.meta).toEqual({ public: true, static: true });
    expect(staticQuery.staleTime).toBe(Number.POSITIVE_INFINITY);
    expect(staticQuery.gcTime).toBe(Number.POSITIVE_INFINITY);

    const staticBatch = apiBatchQuery(sdk.contact.info);
    expect(staticBatch.meta).toEqual({ public: true, static: true });
    expect(staticBatch.staleTime).toBe(Number.POSITIVE_INFINITY);
    expect(staticBatch.gcTime).toBe(Number.POSITIVE_INFINITY);

    const mutablePublic = apiQueryOptions(sdk.organization.authProvider.read, {
      path: { id: 'org-1' },
    });
    expect('meta' in mutablePublic).toBe(false);
    expect('staleTime' in mutablePublic).toBe(false);
    expect('gcTime' in mutablePublic).toBe(false);
  });
});

describe('apiMutation with boundOptions', () => {
  it('applies boundOptions alongside call-time variables', async () => {
    const sdkFn = mock(async (opts: SdkOpts) => ({ data: opts, response: new Response() }));
    const mutate = apiMutation({ fn: sdkFn }, { path: { id: 'org-1' } });

    await mutate({ body: { name: 'Token A' } });

    expect(sdkFn).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: 'org-1' },
        body: { name: 'Token A' },
        throwOnError: true,
      }),
    );
  });

  it('sends boundOptions when called with no variables and keeps boundOptions authoritative over vars', async () => {
    const sdkFn = mock(async (opts: SdkOpts) => ({ data: opts, response: new Response() }));
    const mutate = apiMutation({ fn: sdkFn }, { path: { id: 'org-1' } });

    await mutate();
    expect(sdkFn).toHaveBeenNthCalledWith(1, expect.objectContaining({ path: { id: 'org-1' } }));

    await mutate({ path: { id: 'org-override' }, body: { name: 'Token B' } });
    expect(sdkFn).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ path: { id: 'org-1' }, body: { name: 'Token B' } }),
    );
  });
});
