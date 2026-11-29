import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { clearToken, setToken } from '@template/ui/lib/auth/token';
import { fetchBatchResults } from '@template/ui/lib/batch';
import { useAppStore } from '@template/ui/store';

const setSpoofUserEmail = (spoofUserEmail: string | null) =>
  useAppStore.setState((state) => ({ auth: { ...state.auth, spoofUserEmail } }));

const batchResponseFor = (round: unknown[]) =>
  Response.json({
    data: {
      batch: [round],
      summary: {
        totalRounds: 1,
        completedRounds: 1,
        totalRequests: round.length,
        successfulRequests: round.length,
        failedRequests: 0,
        strategy: 'allowFailures',
        status: 'success',
      },
    },
  });

describe('fetchBatchResults', () => {
  let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>> | undefined;

  afterEach(() => {
    fetchSpy?.mockRestore();
    clearToken();
    setSpoofUserEmail(null);
  });

  it('posts the paths as one allowFailures round with the signed-in JWT and spoof header, and returns that round', async () => {
    const requests: Request[] = [];
    const round = [{ status: 200, body: { data: [] } }];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
      requests.push(input instanceof Request ? input : new Request(input));
      return Response.json({
        data: {
          batch: [round],
          summary: {
            totalRounds: 1,
            completedRounds: 1,
            totalRequests: 1,
            successfulRequests: 1,
            failedRequests: 0,
            strategy: 'allowFailures',
            status: 'success',
          },
        },
      });
    }) as unknown as typeof fetch);

    setToken('jwt-test', new Date(Date.now() + 60_000));
    setSpoofUserEmail('target@example.test');

    expect(
      await fetchBatchResults([
        { path: '/api/v1/me/organizations', headers: { 'x-request-tag': 'dashboard' } },
      ]),
    ).toEqual(round);
    const [request] = requests;
    expect(new URL(request?.url ?? '').pathname).toBe('/api/v1/batch/execute');
    expect(request?.headers.get('authorization')).toBe('Bearer jwt-test');
    expect(request?.headers.get('x-spoof-user-email')).toBe('target@example.test');
    expect(await request?.json()).toEqual({
      strategy: 'allowFailures',
      requests: [
        [
          {
            method: 'GET',
            path: '/api/v1/me/organizations',
            headers: { 'x-request-tag': 'dashboard' },
          },
        ],
      ],
    });
  });

  it('splits past the per-round limit into parallel batches and keeps the answers in order', async () => {
    const sentRoundSizes: number[] = [];
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(input);
      const { requests } = (await request.json()) as { requests: { path: string }[][] };
      const [round = []] = requests;
      sentRoundSizes.push(round.length);
      return batchResponseFor(round.map(({ path }) => ({ status: 200, body: { data: { path } } })));
    }) as unknown as typeof fetch);
    const paths = Array.from(
      { length: 60 },
      (_, index) => `/api/v1/me/organizations?page=${index}`,
    );

    const results = await fetchBatchResults(paths.map((path) => ({ path })));

    expect(sentRoundSizes.sort((a, b) => b - a)).toEqual([50, 10]);
    expect(
      results?.map((result) => (result?.body as { data: { path: string } }).data.path),
    ).toEqual(paths);
  });

  it('leaves the entries of a refused batch unanswered, so each query falls back on its own', async () => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
      Response.json({ error: 'Unauthorized' }, { status: 401 })) as unknown as typeof fetch);

    expect(
      await fetchBatchResults([{ path: '/api/v1/me' }, { path: '/api/v1/me/organizations' }]),
    ).toEqual([undefined, undefined]);
  });
});
