/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk
 * @uses primitive:shared
 */
import { hashKey, type QueryKey } from '@tanstack/react-query';
import type { Client } from '@template/sdk/generated/client';
import { client } from '@template/sdk/generated/client.gen';
import openApiSpec from '@template/sdk/openapi.gen.json';
import { bracketQueryString } from '@template/shared/bracketQuery';

export type BatchQuery = {
  readonly path: string;
  readonly queryKey: QueryKey;
};

type GetRequest = Parameters<Client['get']>[0];

type SpecPaths = { readonly [url: string]: { readonly get?: { readonly operationId?: string } } };

const getOperationIdOfUrl = (url: string): string | undefined =>
  (openApiSpec.paths as SpecPaths)[url]?.get?.operationId;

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

const sameRequestInputs = (params: QueryKeyParams, options: QueryKeyParams): boolean =>
  hashKey([params.path, params.query, params.headers]) ===
  hashKey([options.path, options.query, options.headers]);

const recordingClient = (record: (request: GetRequest) => void): Client =>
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
  void sdkFunction({ ...options, client: recordingClient((recorded) => (request = recorded)) });
  if (!request) throw new Error('batchQuery takes a GET SDK function');

  const queryKey = queryKeyOf(options);
  const params = paramsOfQueryKey(queryKey);
  const operationId = getOperationIdOfUrl(request.url);
  if (params._id !== operationId || params._infinite) {
    throw new Error(`batchQuery: the query key is not ${operationId}'s (${request.url})`);
  }
  if (!sameRequestInputs(params, options)) {
    throw new Error(`batchQuery: the query key was not built from these options (${request.url})`);
  }

  const path = client.buildUrl({
    baseUrl: '',
    url: request.url,
    path: request.path,
    query: request.query,
    querySerializer: bracketQueryString,
  });
  return { path, queryKey };
};
