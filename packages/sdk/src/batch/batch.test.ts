import { describe, expect, it } from 'bun:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import {
  type BatchEntryResponse,
  batchQuery,
  contactDelete,
  contactInfo,
  contactInfoQueryKey,
  inquiryInfoQueryKey,
  meReadManyOrganizations,
  meReadManyOrganizationsInfiniteQueryKey,
  meReadManyOrganizationsQueryKey,
  organizationReadManyArtifacts,
  organizationReadManyArtifactsQueryKey,
  type PrefetchableBatchQuery,
  prefetchBatchQueries,
} from '@template/sdk';

const listBody = { data: [{ id: 'org-1' }], pagination: { total: 1, page: 1 } };
const ownBody = { data: [{ id: 'own-fetch' }], pagination: { total: 1, page: 1 } };

const heldBatch = () => {
  let release: (responses: BatchEntryResponse[]) => void = () => {};
  let markSent: () => void = () => {};
  const sent = new Promise<void>((resolve) => {
    markSent = resolve;
  });
  const sentPaths: string[][] = [];
  const fetchBatchResults = (paths: string[]) => {
    sentPaths.push(paths);
    markSent();
    return new Promise<BatchEntryResponse[]>((resolve) => {
      release = resolve;
    });
  };
  return {
    fetchBatchResults,
    sentPaths,
    releaseWhenSent: async (responses: BatchEntryResponse[]) => {
      await sent;
      release(responses);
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

describe('batchQuery', () => {
  it('builds the path and query key from the SDK function, without sending anything', () => {
    const query = batchQuery(meReadManyOrganizations, meReadManyOrganizationsQueryKey, {
      query: { pageSize: 1000 },
    });
    expect(query.path).toBe('/api/v1/me/organizations?pageSize=1000');
    expect(query.queryKey).toEqual(meReadManyOrganizationsQueryKey({ query: { pageSize: 1000 } }));
  });

  it('fills path parameters and bracket-encodes nested filters', () => {
    const query = batchQuery(organizationReadManyArtifacts, organizationReadManyArtifactsQueryKey, {
      path: { id: 'org-1' },
      query: { searchFields: { name: { contains: 'plan' } } },
    });
    expect(decodeURIComponent(query.path)).toBe(
      '/api/v1/organization/org-1/artifacts?searchFields[name][contains]=plan',
    );
  });

  it('leaves no query string when there are no query options', () => {
    expect(batchQuery(contactInfo, contactInfoQueryKey, {}).path).toBe('/api/v1/contact/info');
  });

  it("refuses a query key that is not the SDK function's own", () => {
    expect(() => batchQuery(contactInfo, inquiryInfoQueryKey, {})).toThrow(
      "the query key is not contactInfo's",
    );
  });

  it('refuses an infinite query key, whose cache entry holds pages, not one response', () => {
    expect(() =>
      batchQuery(meReadManyOrganizations, meReadManyOrganizationsInfiniteQueryKey, {}),
    ).toThrow("the query key is not meReadManyOrganizations's");
  });

  it('refuses a key function that ignores its options', () => {
    expect(() =>
      batchQuery(meReadManyOrganizations, () => meReadManyOrganizationsQueryKey(), {
        query: { pageSize: 1000 },
      }),
    ).toThrow('the query key was not built from these options');
  });

  it('refuses a non-GET SDK function before any request is made', () => {
    expect(() =>
      batchQuery(contactDelete, () => contactInfoQueryKey(), { path: { id: 'contact-1' } }),
    ).toThrow('it called client.delete');
  });
});

describe('prefetchBatchQueries', () => {
  const organizations = batchQuery(meReadManyOrganizations, meReadManyOrganizationsQueryKey, {});
  const contact = batchQuery(contactInfo, contactInfoQueryKey, {});

  it('sends one batch, seeds each success into its own entry, and lets a failed entry fetch on its own', async () => {
    const queryClient = new QueryClient();
    const calls = { count: 0 };
    const sentPaths: string[][] = [];

    await prefetchBatchQueries(
      queryClient,
      [withOwnFetch(organizations, { count: 0 }), withOwnFetch(contact, calls)],
      {
        fetchBatchResults: async (paths) => {
          sentPaths.push(paths);
          return [
            { status: 200, body: listBody },
            { status: 403, body: { error: 'forbidden' } },
          ];
        },
      },
    );

    expect(sentPaths).toEqual([[organizations.path, contact.path]]);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
    expect(queryClient.getQueryData(contact.queryKey)).toEqual(ownBody);
    expect(calls.count).toBe(1);
  });

  it('skips fresh entries and refetches stale ones in one batch when staleTime is 0', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(organizations.queryKey, ownBody);
    const sentPaths: string[][] = [];
    const fetchBatchResults = async (paths: string[]) => {
      sentPaths.push(paths);
      return paths.map(() => ({ status: 200, body: listBody }));
    };
    const query = withOwnFetch(organizations, { count: 0 });

    await prefetchBatchQueries(queryClient, [query], { fetchBatchResults, staleTime: 60_000 });
    await prefetchBatchQueries(queryClient, [query], { fetchBatchResults, staleTime: 0 });

    expect(sentPaths).toEqual([[organizations.path]]);
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
  });

  it('keeps a query meta as its default, so a later fetch without it does not drop it', async () => {
    const queryClient = new QueryClient();
    const query = { ...withOwnFetch(contact, { count: 0 }), meta: { public: true } };
    await prefetchBatchQueries(queryClient, [query], {
      fetchBatchResults: async () => [{ status: 200, body: { data: {} } }],
    });

    await queryClient.fetchQuery({
      queryKey: contact.queryKey,
      queryFn: async () => ({ data: {} }),
      staleTime: 0,
    });

    expect(queryClient.getQueryCache().find({ queryKey: contact.queryKey })?.meta).toEqual({
      public: true,
    });
  });

  it('sends a query once and skips entries already fetching', async () => {
    const queryClient = new QueryClient();
    const batch = heldBatch();
    const query = withOwnFetch(organizations, { count: 0 });

    const first = prefetchBatchQueries(queryClient, [query, query], batch);
    await prefetchBatchQueries(queryClient, [query], batch);
    await batch.releaseWhenSent([{ status: 200, body: listBody }]);
    await first;

    expect(batch.sentPaths).toEqual([[organizations.path]]);
  });

  it('a fetch started while the batch is in flight joins it instead of sending its own request', async () => {
    const queryClient = new QueryClient();
    const batch = heldBatch();
    const calls = { count: 0 };

    const prefetching = prefetchBatchQueries(
      queryClient,
      [withOwnFetch(organizations, calls)],
      batch,
    );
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

  const invalidatedDuringRefresh = async (withMountedHook: boolean) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(organizations.queryKey, {
      data: [],
      pagination: { total: 0, page: 1 },
    });
    const batch = heldBatch();
    const query = withOwnFetch(organizations, { count: 0 });
    const unsubscribe = withMountedHook
      ? new QueryObserver(queryClient, {
          queryKey: organizations.queryKey,
          queryFn: query.queryFn,
          staleTime: Number.POSITIVE_INFINITY,
        }).subscribe(() => {})
      : () => {};

    const prefetching = prefetchBatchQueries(queryClient, [query], { ...batch, staleTime: 0 });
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
    const batch = heldBatch();

    const prefetching = prefetchBatchQueries(
      queryClient,
      [withOwnFetch(organizations, { count: 0 })],
      batch,
    );
    queryClient.clear();
    await batch.releaseWhenSent([{ status: 200, body: listBody }]);
    await prefetching;

    expect(queryClient.getQueryData(organizations.queryKey)).toBeUndefined();
  });

  it('falls back to each query on its own when fetching the batch throws, even synchronously', async () => {
    const queryClient = new QueryClient();
    const calls = { count: 0 };

    await prefetchBatchQueries(queryClient, [withOwnFetch(organizations, calls)], {
      fetchBatchResults: () => {
        throw new Error('network down');
      },
    });

    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(ownBody);
    expect(calls.count).toBe(1);
  });
});
