/**
 * @atlas
 * @kind client
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryFunctionContext } from '@tanstack/react-query';
import { type Client, createClient } from '@template/sdk/generated/client';
import { bracketQueryString } from '@template/shared/bracketQuery';
import { API_VERSION_HEADER } from '@template/shared/utils/apiVersionHeader';
import { apiBaseUrl } from '@template/ui/lib/apiBaseUrl';
import { observeApiVersion } from '@template/ui/lib/apiVersionTracker';
import { fetchStoredTokenAndClearIfExpired } from '@template/ui/lib/auth/token';
import { telemetryFetch } from '@template/ui/lib/browserTelemetry';
import { toRoutePattern } from '@template/ui/lib/toRoutePattern';

export type ExtractSuccess<T> = [Extract<T, { error?: undefined }>] extends [never]
  ? T
  : Extract<T, { error?: undefined }>;

type UnwrapSuccess<S> = S extends { data: infer DataObj }
  ? DataObj extends { data: infer InnerData }
    ? Omit<S, 'data'> & { data: InnerData } & (DataObj extends {
          pagination: infer P;
        }
          ? { pagination: P }
          : unknown)
    : S
  : S;

type UnwrapResponse<T> = UnwrapSuccess<ExtractSuccess<T>>;

interface ApiFetchFunction<T, TVariables> {
  // For React Query queries
  (context: QueryFunctionContext): Promise<UnwrapResponse<T>>;
  // For mutations with variables
  (vars: TVariables): Promise<UnwrapResponse<T>>;
  // For queries/mutations without variables
  (): Promise<UnwrapResponse<T>>;
}

export type ClientInjectedOptions = {
  client?: Client;
  throwOnError?: boolean;
};

export type RequestOptionsFor<TVariables extends Record<string, unknown> | undefined | void> =
  TVariables extends void ? ClientInjectedOptions : TVariables & ClientInjectedOptions;

export const makeAuthenticatedApiFetch = <
  T,
  TVariables extends Record<string, unknown> | undefined | void = void,
>(
  fn: (requestOptions: RequestOptionsFor<TVariables>) => Promise<T>,
  options?: {
    token?: string | null;
    spoofUserEmail?: string | null;
    throwOnError?: boolean;
  },
): ApiFetchFunction<T, TVariables> => {
  const implementation = async (
    contextOrVars?: QueryFunctionContext | TVariables,
  ): Promise<UnwrapResponse<T>> => {
    const headers: Record<string, string> = {};

    headers['Content-Type'] ??= 'application/json';

    const throwOnError = options?.throwOnError ?? true;

    const token = options?.token ?? fetchStoredTokenAndClearIfExpired();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options?.spoofUserEmail) headers['x-spoof-user-email'] = options.spoofUserEmail;

    const baseUrl = apiBaseUrl();
    let routeTemplate: string | undefined;
    const scopedClient = createClient({
      baseUrl,
      headers,
      throwOnError,
      querySerializer: bracketQueryString,
      fetch: (async (request: RequestInfo | URL, init?: RequestInit) => {
        const response = await telemetryFetch(
          request instanceof Request && !init ? request : new Request(request, init),
          routeTemplate,
        );
        observeApiVersion(response.headers.get(API_VERSION_HEADER));
        return response;
      }) as typeof fetch,
    });

    scopedClient.interceptors.request.use((request, opts) => {
      routeTemplate = toRoutePattern(opts.url);
      return request;
    });

    // Generated query keys are a single-element tuple: [requestOptions]
    // Detect React Query context and extract variables from queryKey[0].
    const isQueryContext = (contextOrVars as QueryFunctionContext)?.queryKey !== undefined;
    const vars = (
      isQueryContext ? (contextOrVars as QueryFunctionContext).queryKey[0] : contextOrVars
    ) as TVariables | undefined;

    // hey-api's generated createQueryKey injects `baseUrl` (from the default
    // un-configured client) into queryKey[0]; spreading that here would
    // override the scopedClient's baseUrl and turn admin endpoints into
    // relative URLs against the page origin. Force the scoped baseUrl.
    //
    // Same problem with querySerializer: every generated SDK function
    // hardcodes a per-call `querySerializer: { parameters: { searchFields: ... } }`
    // (a QuerySerializerOptions object, not a function), and the client merge
    // spreads per-call last — so the scoped bracket function is replaced by
    // hey-api's default object-driven serializer, which throws on any nested
    // shape ("Deeply-nested arrays/objects aren't supported"). Force the
    // scoped function in mergedOptions so it wins.
    const mergedOptions = {
      ...((vars ?? {}) as Record<string, unknown>),
      baseUrl,
      querySerializer: bracketQueryString,
      client: scopedClient,
      throwOnError,
    } as unknown as RequestOptionsFor<TVariables>;

    const result = await fn(mergedOptions);

    if (result && typeof result === 'object' && 'response' in result) {
      const response = (result as { response?: Response }).response;
      observeApiVersion(response?.headers?.get(API_VERSION_HEADER));
    }

    // Runtime check: ensure we have a success response (no error field)
    // With throwOnError: true, this should never happen, but we check to help TypeScript
    // and ensure errors are properly thrown for the toast handler
    if (
      throwOnError &&
      result &&
      typeof result === 'object' &&
      'error' in result &&
      result.error !== undefined
    ) {
      throw result.error;
    }

    // Unwrap nested API response: { data: { data, pagination } } -> { data, pagination }
    if (result && typeof result === 'object' && 'data' in result) {
      const apiResult = result as {
        data?: { data?: unknown; [key: string]: unknown };
        [key: string]: unknown;
      };
      if (apiResult.data && typeof apiResult.data === 'object' && 'data' in apiResult.data) {
        const { data: innerData, ...otherKeys } = apiResult.data;
        return {
          ...apiResult,
          ...otherKeys,
          data: innerData,
        } as UnwrapResponse<T>;
      }
    }

    return result as UnwrapResponse<T>;
  };

  return implementation as ApiFetchFunction<T, TVariables>;
};
