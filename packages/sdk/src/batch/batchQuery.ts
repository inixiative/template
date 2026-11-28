/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk
 * @uses primitive:shared
 */
import type { QueryKey } from '@tanstack/react-query';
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

const operationIdOfQueryKey = (queryKey: QueryKey): unknown => {
  const [first] = queryKey;
  return typeof first === 'object' && first !== null && '_id' in first ? first._id : undefined;
};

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
  const operationId = getOperationIdOfUrl(request.url);
  if (operationIdOfQueryKey(queryKey) !== operationId) {
    throw new Error(`batchQuery: the query key is not ${operationId}'s (${request.url})`);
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
