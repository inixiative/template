import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  contactInfoQueryKey,
  inquiryInfoQueryKey,
  prefetchBatchQueries,
  segmentInfoQueryKey,
  settingInfoQueryKey,
  webhookSubscriptionInfoQueryKey,
} from '@template/sdk';
import { makeAuthenticatedBatchResultsFetcher } from '@template/ui/lib/batch';
import {
  MASTER_DATA_GC_TIME,
  MASTER_DATA_QUERIES,
  MASTER_DATA_STALE_TIME,
  MasterDataPrefetcher,
  useContactInfo,
  useInquiryInfo,
  useSegmentInfo,
  useSettingCatalog,
  useSettingInfo,
  useWebhookSubscriptionInfo,
} from '@template/ui/lib/masterData';
import { render, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const masterDataQueries = Object.values(MASTER_DATA_QUERIES);

const prefetchMasterData = (queryClient: QueryClient, token: string) =>
  prefetchBatchQueries(queryClient, masterDataQueries, {
    fetchBatchResults: makeAuthenticatedBatchResultsFetcher({ token }),
    staleTime: MASTER_DATA_STALE_TIME,
    gcTime: MASTER_DATA_GC_TIME,
  });

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

const wrapperFor =
  (queryClient: QueryClient) =>
  ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

const samplePayloads = {
  contact: { types: { email: { input: { type: 'object' } } } },
  inquiry: { types: { invite: { content: { type: 'object' } } } },
  segment: { types: { CustomerRelationship: { operators: ['equals'] } } },
  setting: {
    types: { trees: { User: { __read: 'read', __manage: 'manage' } } },
  },
  webhookSubscription: { types: { CustomerRelationship: { events: ['create'] } } },
};

const allSuccessBatchResponse = () =>
  jsonResponse({
    data: {
      batch: [
        [
          { status: 200, body: { data: samplePayloads.contact } },
          { status: 200, body: { data: samplePayloads.inquiry } },
          { status: 200, body: { data: samplePayloads.segment } },
          { status: 200, body: { data: samplePayloads.setting } },
          { status: 200, body: { data: samplePayloads.webhookSubscription } },
        ],
      ],
      summary: {
        totalRounds: 1,
        completedRounds: 1,
        totalRequests: 5,
        successfulRequests: 5,
        failedRequests: 0,
        strategy: 'allowFailures',
        status: 'success',
      },
    },
  });

const ownInfoPaths: Record<string, unknown> = {
  '/api/v1/contact/info': samplePayloads.contact,
  '/api/v1/inquiry/info': samplePayloads.inquiry,
  '/api/v1/segment/info': samplePayloads.segment,
  '/api/v1/setting/info': samplePayloads.setting,
  '/api/v1/webhookSubscription/info': samplePayloads.webhookSubscription,
};

const routedFetch = (calls: string[], batchResponse: () => Response) =>
  (async (input: RequestInfo | URL) => {
    const request = input instanceof Request ? input : new Request(input);
    const path = new URL(request.url).pathname;
    calls.push(`${request.method} ${path}`);
    if (path === '/api/v1/batch/execute') return batchResponse();
    if (path in ownInfoPaths) return jsonResponse({ data: ownInfoPaths[path] });
    throw new Error(`Unexpected request: ${request.method} ${path}`);
  }) as unknown as typeof fetch;

const batchOf = (entries: { status: number; body: unknown }[]) => () =>
  jsonResponse({
    data: {
      batch: [entries],
      summary: {
        totalRounds: 1,
        completedRounds: 1,
        totalRequests: entries.length,
        successfulRequests: entries.filter((entry) => entry.status < 300).length,
        failedRequests: entries.filter((entry) => entry.status >= 300).length,
        strategy: 'allowFailures',
        status: 'partialSuccess',
      },
    },
  });

const segmentFailsBatch = batchOf([
  { status: 200, body: { data: samplePayloads.contact } },
  { status: 200, body: { data: samplePayloads.inquiry } },
  { status: 500, body: { error: 'temporary failure' } },
  { status: 200, body: { data: samplePayloads.setting } },
  { status: 200, body: { data: samplePayloads.webhookSubscription } },
]);

describe('master data batch prefetch', () => {
  let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>> | undefined;

  beforeEach(() => {
    fetchSpy = undefined;
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
  });

  it('fetches every /info catalog in one POST /api/v1/batch/execute and seeds each cache entry', async () => {
    const requestedUrls: string[] = [];
    const requestedBodies: unknown[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(input);
      requestedUrls.push(`${request.method} ${new URL(request.url).pathname}`);
      requestedBodies.push(await request.clone().json());
      return allSuccessBatchResponse();
    }) as unknown as typeof fetch);

    const queryClient = makeQueryClient();
    await prefetchMasterData(queryClient, 'jwt-test');

    expect(requestedUrls).toEqual(['POST /api/v1/batch/execute']);
    expect(requestedBodies).toEqual([
      {
        strategy: 'allowFailures',
        requests: [masterDataQueries.map((query) => ({ method: 'GET', path: query.path }))],
      },
    ]);
    expect(queryClient.getQueryData(contactInfoQueryKey())).toEqual({
      data: samplePayloads.contact,
    });
    expect(queryClient.getQueryData(inquiryInfoQueryKey())).toEqual({
      data: samplePayloads.inquiry,
    });
    expect(queryClient.getQueryData(segmentInfoQueryKey())).toEqual({
      data: samplePayloads.segment,
    });
    expect(queryClient.getQueryData(settingInfoQueryKey())).toEqual({
      data: samplePayloads.setting,
    });
    expect(queryClient.getQueryData(webhookSubscriptionInfoQueryKey())).toEqual({
      data: samplePayloads.webhookSubscription,
    });

    const wrapper = wrapperFor(queryClient);
    const { result: contactHook } = renderHook(() => useContactInfo(), { wrapper });
    const { result: inquiryHook } = renderHook(() => useInquiryInfo(), { wrapper });
    const { result: segmentHook } = renderHook(() => useSegmentInfo(), { wrapper });
    const { result: settingHook } = renderHook(() => useSettingInfo(), { wrapper });
    const { result: settingCatalogHook } = renderHook(() => useSettingCatalog(), { wrapper });
    const { result: webhookHook } = renderHook(() => useWebhookSubscriptionInfo(), { wrapper });

    expect(contactHook.current.data?.data).toEqual(samplePayloads.contact as never);
    expect(inquiryHook.current.data?.data).toEqual(samplePayloads.inquiry as never);
    expect(segmentHook.current.data?.data).toEqual(samplePayloads.segment as never);
    expect(settingHook.current.data?.data).toEqual(samplePayloads.setting as never);
    expect(settingCatalogHook.current.catalog).toEqual(samplePayloads.setting.types as never);
    expect(webhookHook.current.data?.data).toEqual(samplePayloads.webhookSubscription as never);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('makes no request when every catalog is already cached', async () => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () => {
      throw new Error('fetch should not be called');
    }) as unknown as typeof fetch);

    const queryClient = makeQueryClient();
    for (const [path, payload] of Object.entries(ownInfoPaths)) {
      const query = masterDataQueries.find((candidate) => candidate.path === path);
      if (query) queryClient.setQueryData(query.queryKey, { data: payload });
    }

    await prefetchMasterData(queryClient, 'jwt-test');
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it('sends one batch for concurrent prefetches on the same QueryClient (StrictMode safe)', async () => {
    let resolveBatch: ((response: Response) => void) | undefined;
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      (async () =>
        new Promise<Response>((resolve) => {
          resolveBatch = resolve;
        })) as unknown as typeof fetch,
    );

    const queryClient = makeQueryClient();
    const first = prefetchMasterData(queryClient, 'jwt-test');
    const second = prefetchMasterData(queryClient, 'jwt-test');

    await waitFor(() => expect(resolveBatch).toBeDefined());
    resolveBatch?.(allSuccessBatchResponse());
    await Promise.all([first, second]);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(contactInfoQueryKey())).toEqual({
      data: samplePayloads.contact,
    });
  });

  it('fetches a catalog the batch failed on with its own GET /info', async () => {
    const calls: string[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(routedFetch(calls, segmentFailsBatch));

    const queryClient = makeQueryClient();
    await prefetchMasterData(queryClient, 'jwt-test');

    expect(queryClient.getQueryData<{ data: unknown }>(segmentInfoQueryKey())?.data).toEqual(
      samplePayloads.segment,
    );
    expect(calls).toEqual(['POST /api/v1/batch/execute', 'GET /api/v1/segment/info']);
  });

  it('never seeds { data: null } or a body without data; those catalogs fetch on their own', async () => {
    const calls: string[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      routedFetch(
        calls,
        batchOf([
          { status: 200, body: { data: null } },
          { status: 200, body: {} },
          { status: 200, body: { data: samplePayloads.segment } },
          { status: 200, body: { data: samplePayloads.setting } },
          { status: 200, body: { data: samplePayloads.webhookSubscription } },
        ]),
      ),
    );

    const queryClient = makeQueryClient();
    await prefetchMasterData(queryClient, 'jwt-test');

    expect(queryClient.getQueryData<{ data: unknown }>(contactInfoQueryKey())?.data).toEqual(
      samplePayloads.contact,
    );
    expect(queryClient.getQueryData<{ data: unknown }>(inquiryInfoQueryKey())?.data).toEqual(
      samplePayloads.inquiry,
    );
    expect(calls.sort()).toEqual(
      ['GET /api/v1/contact/info', 'GET /api/v1/inquiry/info', 'POST /api/v1/batch/execute'].sort(),
    );
  });

  it('a batch answered 401 or a network failure never throws and seeds nothing from the batch', async () => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(input);
      if (new URL(request.url).pathname === '/api/v1/batch/execute') {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      throw new Error('network offline');
    }) as unknown as typeof fetch);

    const queryClient = makeQueryClient();
    await prefetchMasterData(queryClient, 'expired-jwt');

    expect(queryClient.getQueryData(contactInfoQueryKey())).toBeUndefined();
  });

  it('MasterDataPrefetcher makes no request while disabled and fetches once when enabled', async () => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
      allSuccessBatchResponse()) as unknown as typeof fetch);

    const queryClient = makeQueryClient();
    const Wrapper = wrapperFor(queryClient);
    const { rerender } = render(
      <Wrapper>
        <MasterDataPrefetcher enabled={false} />
      </Wrapper>,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(0);

    rerender(
      <Wrapper>
        <MasterDataPrefetcher enabled />
      </Wrapper>,
    );
    await waitFor(() =>
      expect(queryClient.getQueryData(contactInfoQueryKey())).toEqual({
        data: samplePayloads.contact,
      }),
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('a useContactInfo mounted beside MasterDataPrefetcher joins the batch instead of its own request', async () => {
    const calls: string[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      routedFetch(calls, allSuccessBatchResponse),
    );

    const ChildReader = () => {
      const { data } = useContactInfo();
      return <div data-testid="contact-keys">{Object.keys(data?.data?.types ?? {}).join(',')}</div>;
    };

    const queryClient = makeQueryClient();
    const { getByTestId } = render(
      <QueryClientProvider client={queryClient}>
        <MasterDataPrefetcher />
        <ChildReader />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(getByTestId('contact-keys').textContent).toBe('email'));
    expect(calls).toEqual(['POST /api/v1/batch/execute']);
  });

  it('a useSegmentInfo mounted during a batch that fails for it gets its own GET /info answer', async () => {
    const calls: string[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(routedFetch(calls, segmentFailsBatch));

    const SegmentReader = () => {
      const { data } = useSegmentInfo();
      return <div data-testid="segment-keys">{Object.keys(data?.data?.types ?? {}).join(',')}</div>;
    };

    const queryClient = makeQueryClient();
    const { getByTestId } = render(
      <QueryClientProvider client={queryClient}>
        <MasterDataPrefetcher />
        <SegmentReader />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(getByTestId('segment-keys').textContent).toBe('CustomerRelationship'),
    );
    expect(calls).toEqual(['POST /api/v1/batch/execute', 'GET /api/v1/segment/info']);
  });

  it('fetches again after queryClient.clear() (logout, then login)', async () => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
      allSuccessBatchResponse()) as unknown as typeof fetch);

    const queryClient = makeQueryClient();
    await prefetchMasterData(queryClient, 'jwt-1');
    queryClient.clear();
    expect(queryClient.getQueryData(contactInfoQueryKey())).toBeUndefined();

    await prefetchMasterData(queryClient, 'jwt-2');
    expect(queryClient.getQueryData(contactInfoQueryKey())).toEqual({
      data: samplePayloads.contact,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('an anonymous useContactInfo fetches GET /api/v1/contact/info directly, with no batch', async () => {
    const calls: string[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      routedFetch(calls, allSuccessBatchResponse),
    );

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useContactInfo(), { wrapper: wrapperFor(queryClient) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.data).toEqual(samplePayloads.contact as never);
    expect(calls).toEqual(['GET /api/v1/contact/info']);
  });
});
