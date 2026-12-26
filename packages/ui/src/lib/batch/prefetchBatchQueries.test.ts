import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { onlineManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import {
  batchQuery,
  contactInfo,
  meReadManyOrganizations,
  meReadManyOrganizationsQueryKey,
} from '@template/sdk';
import type { BatchEntryResponse } from '@template/ui/lib/batch/fetchBatchResults';
import {
  type PrefetchableBatchQuery,
  prefetchBatchQueries,
} from '@template/ui/lib/batch/prefetchBatchQueries';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';

const listBody = { data: [{ id: 'org-1' }], pagination: { total: 1, page: 1 } };
const ownBody = { data: [{ id: 'own-fetch' }], pagination: { total: 1, page: 1 } };

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>> | undefined;

afterEach(() => {
  fetchSpy?.mockRestore();
  fetchSpy = undefined;
});

const pathsOfBatchRequest = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { requests } = (await request.json()) as { requests: { path: string }[][] };
  return (requests[0] ?? []).map(({ path }) => path);
};

const answerBatches = (answer: (paths: string[]) => BatchEntryResponse[]) => {
  const sentPaths: string[][] = [];
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
    const paths = await pathsOfBatchRequest(input);
    sentPaths.push(paths);
    return batchExecuteResponse(answer(paths));
  }) as unknown as typeof fetch);
  return sentPaths;
};

const holdBatches = () => {
  const sentPaths: string[][] = [];
  let release: (entries: BatchEntryResponse[]) => void = () => {};
  let markSent: () => void = () => {};
  const sent = new Promise<void>((resolve) => {
    markSent = resolve;
  });
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
    sentPaths.push(await pathsOfBatchRequest(input));
    const answered = new Promise<Response>((resolve) => {
      release = (entries) => resolve(batchExecuteResponse(entries));
    });
    markSent();
    return answered;
  }) as unknown as typeof fetch);
  return {
    sentPaths,
    releaseWhenSent: async (entries: BatchEntryResponse[]) => {
      await sent;
      release(entries);
    },
  };
};

const withOwnFetch = (
  query: ReturnType<typeof batchQuery>,
  calls: { count: number },
): PrefetchableBatchQuery => ({
  ...query,
  queryFn: async () => {
    calls.count += 1;
    return ownBody;
  },
});

describe('prefetchBatchQueries', () => {
  const organizations = batchQuery(meReadManyOrganizations, {});
  const contact = batchQuery(contactInfo, {});

  it('sends one batch, seeds each success into its own entry, and lets a 5xx entry fetch on its own', async () => {
    const queryClient = new QueryClient();
    const calls = { count: 0 };
    const sentPaths = answerBatches(() => [
      { status: 200, body: listBody },
      { status: 500, body: { error: 'Internal Server Error' } },
    ]);

    await prefetchBatchQueries(queryClient, [
      withOwnFetch(organizations, { count: 0 }),
      withOwnFetch(contact, calls),
    ]);

    expect(sentPaths).toEqual([[organizations.path, contact.path]]);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
    expect(queryClient.getQueryData(contact.queryKey)).toEqual(ownBody);
    expect(calls.count).toBe(1);
  });

  it("makes a 4xx entry that query's error, as its own request would, without sending it again", async () => {
    const queryClient = new QueryClient();
    const calls = { count: 0 };
    const refusal = { error: 'Forbidden', message: 'not yours' };
    answerBatches(() => [{ status: 403, body: refusal }]);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);

    expect(calls.count).toBe(0);
    expect(queryClient.getQueryState<unknown, unknown>(organizations.queryKey)?.error).toEqual(
      refusal,
    );
  });

  it('retries a 4xx entry on its own as often as the client retries a lone query', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
    const calls = { count: 0 };
    answerBatches(() => [{ status: 403, body: { error: 'Forbidden' } }]);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);

    expect(calls.count).toBe(1);
  });

  it('never seeds { data: null } or a body without data; those queries fetch on their own', async () => {
    const queryClient = new QueryClient();
    const nullCalls = { count: 0 };
    const emptyCalls = { count: 0 };
    answerBatches(() => [
      { status: 200, body: { data: null } },
      { status: 200, body: {} },
    ]);

    await prefetchBatchQueries(queryClient, [
      withOwnFetch(organizations, nullCalls),
      withOwnFetch(contact, emptyCalls),
    ]);

    expect([nullCalls.count, emptyCalls.count]).toEqual([1, 1]);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(ownBody);
  });

  it('falls back when the batch answers 200 in a shape it does not recognise', async () => {
    const queryClient = new QueryClient();
    const calls = { count: 0 };
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
      Response.json({ data: { batch: null } })) as unknown as typeof fetch);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);

    expect(calls.count).toBe(1);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(ownBody);
  });

  it('a 4xx entry with no body is an empty error, as hey-api throws for a lone request', async () => {
    const queryClient = new QueryClient();
    answerBatches(() => [{ status: 404, body: null }]);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, { count: 0 })]);

    expect(queryClient.getQueryState<unknown, unknown>(organizations.queryKey)?.error).toEqual({});
  });

  it("skips an entry fresh by the query's own staleTime and refetches it once stale", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(organizations.queryKey, ownBody);
    const sentPaths = answerBatches((paths) => paths.map(() => ({ status: 200, body: listBody })));
    const query = withOwnFetch(organizations, { count: 0 });

    await prefetchBatchQueries(queryClient, [{ ...query, staleTime: 60_000 }]);
    await prefetchBatchQueries(queryClient, [{ ...query, staleTime: 0 }]);

    expect(sentPaths).toEqual([[organizations.path]]);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
  });

  it("leaves an entry fresh by the client's default staleTime when the query sets none", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    queryClient.setQueryData(organizations.queryKey, ownBody);
    const sentPaths = answerBatches(() => [{ status: 200, body: listBody }]);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, { count: 0 })]);

    expect(sentPaths).toEqual([]);
  });

  it("puts a query's meta on its own entry only, never on a sibling key it partly matches", async () => {
    const queryClient = new QueryClient();
    const query = { ...withOwnFetch(organizations, { count: 0 }), meta: { public: true } };
    answerBatches(() => [{ status: 200, body: listBody }]);
    await prefetchBatchQueries(queryClient, [query]);
    const siblingKey = meReadManyOrganizationsQueryKey({ query: { pageSize: 10 } });
    await queryClient.fetchQuery({ queryKey: siblingKey, queryFn: async () => listBody });

    expect(queryClient.getQueryCache().find({ queryKey: organizations.queryKey })?.meta).toEqual({
      public: true,
    });
    expect(queryClient.getQueryCache().find({ queryKey: siblingKey })?.meta).toBeUndefined();
  });

  it('keeps a gcTime shorter than the default', async () => {
    const queryClient = new QueryClient();
    answerBatches(() => [{ status: 200, body: listBody }]);
    await prefetchBatchQueries(queryClient, [
      { ...withOwnFetch(organizations, { count: 0 }), gcTime: 1000 },
    ]);

    expect(queryClient.getQueryCache().find({ queryKey: organizations.queryKey })?.gcTime).toBe(
      1000,
    );
  });

  it('sends nothing while offline, and sends one batch once the browser is back online', async () => {
    const queryClient = new QueryClient();
    queryClient.mount();
    const batch = holdBatches();
    onlineManager.setOnline(false);
    try {
      const prefetching = prefetchBatchQueries(queryClient, [
        withOwnFetch(organizations, { count: 0 }),
        withOwnFetch(contact, { count: 0 }),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(batch.sentPaths).toEqual([]);

      onlineManager.setOnline(true);
      await batch.releaseWhenSent([
        { status: 200, body: listBody },
        { status: 200, body: listBody },
      ]);
      await prefetching;
      expect(batch.sentPaths).toEqual([[organizations.path, contact.path]]);
      expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
    } finally {
      onlineManager.setOnline(true);
      queryClient.unmount();
    }
  });

  it('sends a query once, and a second prefetch of it while in flight waits on that one fetch', async () => {
    const queryClient = new QueryClient();
    const batch = holdBatches();
    const query = withOwnFetch(organizations, { count: 0 });

    const first = prefetchBatchQueries(queryClient, [query, query]);
    const second = prefetchBatchQueries(queryClient, [query]);
    await batch.releaseWhenSent([{ status: 200, body: listBody }]);
    await Promise.all([first, second]);

    expect(batch.sentPaths).toEqual([[organizations.path]]);
  });

  it('a fetch started while the batch is in flight joins it instead of sending its own request', async () => {
    const queryClient = new QueryClient();
    const batch = holdBatches();
    const calls = { count: 0 };

    const prefetching = prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);
    const joined = queryClient.fetchQuery({
      queryKey: organizations.queryKey,
      queryFn: async () => {
        calls.count += 1;
        return ownBody;
      },
    });
    await batch.releaseWhenSent([{ status: 200, body: listBody }]);

    expect(await joined).toEqual(listBody);
    await prefetching;
    expect(calls.count).toBe(0);
  });

  it('an invalidate during a refresh batch that then fails fetches on its own once, not twice', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(organizations.queryKey, ownBody);
    const batch = holdBatches();
    const calls = { count: 0 };

    const prefetching = prefetchBatchQueries(queryClient, [
      { ...withOwnFetch(organizations, calls), staleTime: 0 },
    ]);
    const invalidating = queryClient.invalidateQueries({
      queryKey: organizations.queryKey,
      refetchType: 'all',
    });
    await batch.releaseWhenSent([{ status: 500, body: null }]);
    await Promise.all([prefetching, invalidating]);

    expect(calls.count).toBe(1);
  });

  it('a clear while the batch is in flight sends no request of its own when the batch then fails', async () => {
    const queryClient = new QueryClient();
    const batch = holdBatches();
    const calls = { count: 0 };

    const prefetching = prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);
    queryClient.clear();
    await batch.releaseWhenSent([{ status: 500, body: null }]);
    await prefetching;

    expect(calls.count).toBe(0);
  });

  const invalidatedDuringRefresh = async (withMountedHook: boolean) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(organizations.queryKey, {
      data: [],
      pagination: { total: 0, page: 1 },
    });
    const batch = holdBatches();
    const query = withOwnFetch(organizations, { count: 0 });
    const unsubscribe = withMountedHook
      ? new QueryObserver(queryClient, {
          queryKey: organizations.queryKey,
          queryFn: query.queryFn,
          staleTime: Number.POSITIVE_INFINITY,
        }).subscribe(() => {})
      : () => {};

    const prefetching = prefetchBatchQueries(queryClient, [{ ...query, staleTime: 0 }]);
    const invalidating = queryClient.invalidateQueries({
      queryKey: organizations.queryKey,
      refetchType: 'all',
    });
    await batch.releaseWhenSent([{ status: 200, body: listBody }]);
    await Promise.all([prefetching, invalidating]);
    unsubscribe();
    return queryClient.getQueryData(organizations.queryKey);
  };

  it('an invalidate during a refresh batch refetches on its own, not from the older batch answer', async () => {
    expect(await invalidatedDuringRefresh(true)).toEqual(ownBody);
  });

  it('an invalidate during a refresh batch refetches on its own even with no hook mounted', async () => {
    expect(await invalidatedDuringRefresh(false)).toEqual(ownBody);
  });

  it('a clear while the batch is in flight keeps its answer out of the new cache', async () => {
    const queryClient = new QueryClient();
    const batch = holdBatches();

    const prefetching = prefetchBatchQueries(queryClient, [
      withOwnFetch(organizations, { count: 0 }),
    ]);
    queryClient.clear();
    await batch.releaseWhenSent([{ status: 200, body: listBody }]);
    await prefetching;

    expect(queryClient.getQueryData(organizations.queryKey)).toBeUndefined();
  });

  it('falls back to each query on its own when fetching the batch throws, even synchronously', async () => {
    const queryClient = new QueryClient();
    const calls = { count: 0 };

    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((() => {
      throw new Error('network down');
    }) as unknown as typeof fetch);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);

    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(ownBody);
    expect(calls.count).toBe(1);
  });

  it('retries a 429 batch together without falling back to individual fetches', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
    const orgCalls = { count: 0 };
    const contactCalls = { count: 0 };
    let batchAttempts = 0;

    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () => {
      batchAttempts += 1;
      if (batchAttempts === 1) {
        return Response.json(
          { message: 'Rate limit exceeded' },
          { status: 429, headers: { 'Retry-After': '0' } },
        );
      }
      return batchExecuteResponse([
        { status: 200, body: listBody },
        { status: 200, body: { data: { contact: 'ok' } } },
      ]);
    }) as unknown as typeof fetch);

    await prefetchBatchQueries(queryClient, [
      withOwnFetch(organizations, orgCalls),
      withOwnFetch(contact, contactCalls),
    ]);

    expect(batchAttempts).toBe(2);
    expect(orgCalls.count).toBe(0);
    expect(contactCalls.count).toBe(0);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
    expect(queryClient.getQueryData(contact.queryKey)).toEqual({ data: { contact: 'ok' } });
  });

  it('does not fan out into individual requests when the grouped 429 retry is still rate-limited', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
    const orgCalls = { count: 0 };
    const contactCalls = { count: 0 };
    let batchAttempts = 0;

    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () => {
      batchAttempts += 1;
      return Response.json(
        { message: 'Rate limit exceeded' },
        { status: 429, headers: { 'Retry-After': '0' } },
      );
    }) as unknown as typeof fetch);

    await prefetchBatchQueries(queryClient, [
      withOwnFetch(organizations, orgCalls),
      withOwnFetch(contact, contactCalls),
    ]);

    expect(batchAttempts).toBe(2);
    expect(orgCalls.count).toBe(0);
    expect(contactCalls.count).toBe(0);
    expect(queryClient.getQueryState(organizations.queryKey)?.error as unknown).toEqual({
      message: 'Rate limit exceeded',
    });
    expect(queryClient.getQueryState(contact.queryKey)?.error as unknown).toEqual({
      message: 'Rate limit exceeded',
    });
  });

  it('cancels the grouped 429 retry when queryClient.clear() runs during Retry-After sleep', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
    let batchAttempts = 0;

    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () => {
      batchAttempts += 1;
      return Response.json(
        { message: 'Rate limit exceeded' },
        { status: 429, headers: { 'Retry-After': '0.05' } },
      );
    }) as unknown as typeof fetch);

    const prefetching = prefetchBatchQueries(queryClient, [
      withOwnFetch(organizations, { count: 0 }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    queryClient.clear();
    await prefetching;
    await new Promise((resolve) => setTimeout(resolve, 70));

    expect(batchAttempts).toBe(1);
  });

  it('does not leak retry:false onto a later refetch after a grouped 429 fails', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
    let ownAttempts = 0;
    const query: PrefetchableBatchQuery = {
      ...organizations,
      queryFn: async () => {
        ownAttempts += 1;
        throw new Error('server down');
      },
    };

    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
      Response.json(
        { message: 'Rate limit exceeded' },
        { status: 429, headers: { 'Retry-After': '0' } },
      )) as unknown as typeof fetch);

    await prefetchBatchQueries(queryClient, [query]);
    expect(ownAttempts).toBe(0);

    await queryClient.refetchQueries({ queryKey: organizations.queryKey, type: 'all' });
    expect(ownAttempts).toBe(2);
  });

  it('honors per-key queryClient.setQueryDefaults retry settings', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryDefaults(organizations.queryKey, { retry: 2, retryDelay: 0 });
    let ownAttempts = 0;
    const query: PrefetchableBatchQuery = {
      ...organizations,
      queryFn: async () => {
        ownAttempts += 1;
        throw new Error('still failing');
      },
    };
    answerBatches(() => [{ status: 403, body: { error: 'Forbidden' } }]);

    await prefetchBatchQueries(queryClient, [query]);
    expect(ownAttempts).toBe(2);
  });

  it('still retries an inner 429 sub-entry from a 200 batch envelope', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, retryDelay: 0 } },
    });
    const calls = { count: 0 };
    answerBatches(() => [{ status: 429, body: { message: 'Route rate limit' } }]);

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)]);

    expect(calls.count).toBe(1);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(ownBody);
  });
});
