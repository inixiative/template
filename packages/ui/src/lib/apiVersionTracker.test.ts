import { afterEach, describe, expect, it, mock } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { API_VERSION_HEADER } from '@template/shared/utils/apiVersionHeader';
import {
  bindApiVersionQueryClient,
  observeApiVersion,
  resetObservedApiVersion,
} from '@template/ui/lib/apiVersionTracker';
import { makeAuthenticatedApiFetch } from '@template/ui/lib/makeAuthenticatedApiFetch';

describe('apiVersionTracker', () => {
  afterEach(() => {
    bindApiVersionQueryClient(null);
    resetObservedApiVersion();
  });

  it('invalidates only static queries when the observed x-api-version changes', async () => {
    const queryClient = new QueryClient();
    bindApiVersionQueryClient(queryClient);

    const staticKey = ['static-catalog'];
    const dynamicKey = ['dynamic-record'];
    queryClient.getQueryCache().build(queryClient, {
      queryKey: staticKey,
      meta: { public: true, static: true },
    });
    queryClient.setQueryData(staticKey, { version: 1 });
    queryClient.setQueryData(dynamicKey, { secret: true });

    const invalidateSpy = mock(queryClient.invalidateQueries.bind(queryClient));
    queryClient.invalidateQueries = invalidateSpy as typeof queryClient.invalidateQueries;

    expect(observeApiVersion('sha-1')).toBe(false);
    expect(observeApiVersion('sha-1')).toBe(false);
    expect(invalidateSpy).toHaveBeenCalledTimes(0);

    expect(observeApiVersion('sha-2')).toBe(true);
    expect(invalidateSpy).toHaveBeenCalledTimes(1);

    expect(queryClient.getQueryState(staticKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(dynamicKey)?.isInvalidated).toBe(false);
  });

  it('observes x-api-version responses flowing through makeAuthenticatedApiFetch', async () => {
    const queryClient = new QueryClient();
    bindApiVersionQueryClient(queryClient);

    const staticKey = ['static-info'];
    queryClient.getQueryCache().build(queryClient, {
      queryKey: staticKey,
      meta: { public: true, static: true },
    });
    queryClient.setQueryData(staticKey, { ok: true });

    let currentVersion = 'deploy-a';
    const sdkFn = mock(async () => ({
      data: { data: { ok: true } },
      response: new Response(null, { headers: { [API_VERSION_HEADER]: currentVersion } }),
    }));
    const fetcher = makeAuthenticatedApiFetch(sdkFn);

    await fetcher();
    expect(queryClient.getQueryState(staticKey)?.isInvalidated).toBe(false);

    currentVersion = 'deploy-b';
    await fetcher();
    expect(queryClient.getQueryState(staticKey)?.isInvalidated).toBe(true);
  });
});
