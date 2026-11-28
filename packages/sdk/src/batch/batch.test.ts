import { describe, expect, it } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import {
  type BatchRequestResult,
  batchQuery,
  contactInfo,
  contactInfoQueryKey,
  fetchAndSeedBatchQueries,
  makeBatchedQueryFn,
  meReadManyOrganizations,
  meReadManyOrganizationsQueryKey,
  organizationReadManyArtifacts,
  organizationReadManyArtifactsQueryKey,
} from '@template/sdk';

const listBody = { data: [{ id: 'org-1' }], pagination: { total: 1, page: 1 } };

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
});

describe('fetchAndSeedBatchQueries', () => {
  const organizations = batchQuery(meReadManyOrganizations, meReadManyOrganizationsQueryKey, {});
  const contact = batchQuery(contactInfo, contactInfoQueryKey, {});

  it('sends one batch and seeds each success into its own cache entry, leaving failures unseeded', async () => {
    const queryClient = new QueryClient();
    const sentPaths: string[][] = [];
    const results: BatchRequestResult[] = [
      { status: 200, body: listBody },
      { status: 403, body: { error: 'forbidden' } },
    ];

    const outcome = await fetchAndSeedBatchQueries(queryClient, [organizations, contact], {
      send: async (paths) => {
        sentPaths.push(paths);
        return results;
      },
    });

    expect(sentPaths).toEqual([[organizations.path, contact.path]]);
    expect(outcome).toEqual({ loaded: [organizations], failed: [contact], skipped: [] });
    expect(queryClient.getQueryData(organizations.queryKey)).toEqual(listBody);
    expect(queryClient.getQueryData(contact.queryKey)).toBeUndefined();
  });

  it('skips queries already cached or already in a batch in flight', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(contact.queryKey, { data: {} });
    let release: (results: BatchRequestResult[]) => void = () => {};
    const sentPaths: string[][] = [];
    const send = (paths: string[]) => {
      sentPaths.push(paths);
      return new Promise<BatchRequestResult[]>((resolve) => {
        release = resolve;
      });
    };

    const first = fetchAndSeedBatchQueries(queryClient, [organizations, contact], { send });
    const second = await fetchAndSeedBatchQueries(queryClient, [organizations], { send });
    release([{ status: 200, body: listBody }]);

    expect(second).toEqual({ loaded: [], failed: [], skipped: [organizations] });
    expect((await first).skipped).toEqual([contact]);
    expect(sentPaths).toEqual([[organizations.path]]);
  });

  it('marks every query failed when sending throws', async () => {
    const queryClient = new QueryClient();
    const outcome = await fetchAndSeedBatchQueries(queryClient, [organizations], {
      send: async () => {
        throw new Error('network down');
      },
    });
    expect(outcome.failed).toEqual([organizations]);
  });
});

describe('makeBatchedQueryFn', () => {
  const organizations = batchQuery(meReadManyOrganizations, meReadManyOrganizationsQueryKey, {});

  it('waits for the batch in flight and answers from it without its own request', async () => {
    const queryClient = new QueryClient();
    let release: (results: BatchRequestResult[]) => void = () => {};
    void fetchAndSeedBatchQueries(queryClient, [organizations], {
      send: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    });
    let fallbackCalls = 0;
    const query = queryClient.fetchQuery({
      queryKey: organizations.queryKey,
      queryFn: makeBatchedQueryFn(queryClient, async () => {
        fallbackCalls += 1;
        return listBody;
      }),
    });
    release([{ status: 200, body: listBody }]);

    expect(await query).toEqual(listBody);
    expect(fallbackCalls).toBe(0);
  });

  it('fetches on its own when no batch is in flight, so a refetch is never answered from stale cache', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(organizations.queryKey, listBody);
    const fresh = { data: [{ id: 'org-2' }], pagination: { total: 1, page: 1 } };
    const refetched = await queryClient.fetchQuery({
      queryKey: organizations.queryKey,
      queryFn: makeBatchedQueryFn(queryClient, async () => fresh),
      staleTime: 0,
    });
    expect(refetched).toEqual(fresh);
  });

  it('falls back to its own request when the batch failed for its query', async () => {
    const queryClient = new QueryClient();
    const batch = fetchAndSeedBatchQueries(queryClient, [organizations], {
      send: async () => [{ status: 500, body: {} }],
    });
    const result = await queryClient.fetchQuery({
      queryKey: organizations.queryKey,
      queryFn: makeBatchedQueryFn(queryClient, async () => listBody),
    });
    await batch;
    expect(result).toEqual(listBody);
  });
});
