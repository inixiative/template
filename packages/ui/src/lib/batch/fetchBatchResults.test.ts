import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { clearToken, setToken } from '@template/ui/lib/auth/token';
import { fetchBatchResults } from '@template/ui/lib/batch';
import { useAppStore } from '@template/ui/store';

const setSpoofUserEmail = (spoofUserEmail: string | null) =>
  useAppStore.setState((state) => ({ auth: { ...state.auth, spoofUserEmail } }));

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

    expect(await fetchBatchResults(['/api/v1/me/organizations'])).toEqual(round);
    const [request] = requests;
    expect(new URL(request?.url ?? '').pathname).toBe('/api/v1/batch/execute');
    expect(request?.headers.get('authorization')).toBe('Bearer jwt-test');
    expect(request?.headers.get('x-spoof-user-email')).toBe('target@example.test');
    expect(await request?.json()).toEqual({
      strategy: 'allowFailures',
      requests: [[{ method: 'GET', path: '/api/v1/me/organizations' }]],
    });
  });

  it('rejects when the batch itself is refused', async () => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
      Response.json({ error: 'Unauthorized' }, { status: 401 })) as unknown as typeof fetch);

    expect(fetchBatchResults(['/api/v1/me'])).rejects.toBeDefined();
  });
});
