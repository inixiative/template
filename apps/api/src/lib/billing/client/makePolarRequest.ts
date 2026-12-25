/**
 * @atlas
 * @kind constructor
 * @constructs polarRequest
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import { makeError } from '#/lib/errors';

const POLAR_API_BASE = 'https://api.polar.sh';
const POLAR_SANDBOX_API_BASE = 'https://sandbox-api.polar.sh';

export type PolarRequestConfig = {
  apiKey?: string;
  sandbox?: boolean;
  fetchFn?: typeof fetch;
};

export type PolarResponse<T> = { status: number; data: T };

export type PolarRequest = <T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
) => Promise<PolarResponse<T>>;

export const makePolarRequest = (config: PolarRequestConfig): PolarRequest => {
  const baseUrl = config.sandbox ? POLAR_SANDBOX_API_BASE : POLAR_API_BASE;
  const fetchFn = config.fetchFn ?? fetch;

  return async <T>(method: string, path: string, body?: unknown) => {
    if (!config.apiKey)
      throw makeError({
        status: 503,
        message: 'Polar billing is not configured (missing API key)',
      });

    const response = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json') ?? false;
    return { status: response.status, data: (text && isJson ? JSON.parse(text) : text) as T };
  };
};
