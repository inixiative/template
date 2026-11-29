/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk, primitive:batch
 * @uses primitive:shared
 */
import { hashKey, type QueryKey } from '@tanstack/react-query';
import { type Client, mergeHeaders } from '@template/sdk/generated/client';
import { client } from '@template/sdk/generated/client.gen';
import type { BatchExecuteData } from '@template/sdk/generated/types.gen';
import openApiSpec from '@template/sdk/openapi.gen.json';
import {
  escapeBatchInterpolation,
  escapeBatchReferencesInUrlValue,
} from '@template/shared/batchInterpolation';
import { bracketQueryString } from '@template/shared/bracketQuery';

export type BatchSubrequest = Pick<
  BatchExecuteData['body']['requests'][number][number],
  'path' | 'headers'
>;

export type BatchQuery = BatchSubrequest & {
  readonly queryKey: QueryKey;
};

type GetRequest = Parameters<Client['get']>[0];

type SpecPaths = { readonly [url: string]: { readonly get?: { readonly operationId?: string } } };

const operationIdOfUrl = (url: string): string | undefined =>
  (openApiSpec.paths as SpecPaths)[url]?.get?.operationId;

const escapeBatchReferencesInUrlValues = (value: unknown): unknown => {
  if (typeof value === 'string') return escapeBatchReferencesInUrlValue(value);
  if (Array.isArray(value)) return value.map(escapeBatchReferencesInUrlValues);
  if (typeof value !== 'object' || value === null) return value;
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, escapeBatchReferencesInUrlValues(entry)]),
  );
};

const headersOfRequest = (request: GetRequest): Record<string, string> | undefined => {
  const headers = [...mergeHeaders(request.headers).entries()].map(
    ([name, value]) => [name, escapeBatchInterpolation(value)] as const,
  );
  return headers.length > 0 ? Object.fromEntries(headers) : undefined;
};

type QueryKeyParams = {
  _id?: unknown;
  _infinite?: unknown;
  path?: unknown;
  query?: unknown;
  headers?: unknown;
};

const paramsOfQueryKey = (queryKey: QueryKey): QueryKeyParams => {
  const [first] = queryKey;
  return typeof first === 'object' && first !== null ? first : {};
};

const isQueryKeyBuiltFromOptions = (params: QueryKeyParams, options: QueryKeyParams): boolean =>
  hashKey([params.path, params.query, params.headers]) ===
  hashKey([options.path, options.query, options.headers]);

const makeRequestRecordingClient = (record: (request: GetRequest) => void): Client =>
  new Proxy(client, {
    get: (target, property, receiver) => {
      if (property === 'get') {
        return (request: GetRequest) => {
          record(request);
          return Promise.resolve({ data: undefined });
        };
      }
      if (typeof property === 'string' && property !== 'getConfig') {
        throw new Error(`batchQuery takes a GET SDK function; it called client.${property}`);
      }
      return Reflect.get(target, property, receiver);
    },
  });

export const batchQuery = <TOptions extends object>(
  sdkFunction: (options: TOptions & { client: Client }) => unknown,
  queryKeyOf: (options: TOptions) => QueryKey,
  options: TOptions,
): BatchQuery => {
  let request: GetRequest | undefined;
  void sdkFunction({
    ...options,
    client: makeRequestRecordingClient((recorded) => (request = recorded)),
  });
  if (!request) throw new Error('batchQuery takes a GET SDK function');

  const queryKey = queryKeyOf(options);
  const params = paramsOfQueryKey(queryKey);
  const operationId = operationIdOfUrl(request.url);
  if (params._id !== operationId || params._infinite) {
    throw new Error(`batchQuery: the query key is not ${operationId}'s (${request.url})`);
  }
  if (!isQueryKeyBuiltFromOptions(params, options)) {
    throw new Error(`batchQuery: the query key was not built from these options (${request.url})`);
  }

  const path = client.buildUrl({
    baseUrl: '',
    url: request.url,
    path: escapeBatchReferencesInUrlValues(request.path) as GetRequest['path'],
    query: escapeBatchReferencesInUrlValues(request.query) as GetRequest['query'],
    querySerializer: bracketQueryString,
  });
  const headers = headersOfRequest(request);
  return { path, ...(headers && { headers }), queryKey };
};
