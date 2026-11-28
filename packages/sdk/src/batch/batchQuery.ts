/**
 * @atlas
 * @kind utils
 * @partOf primitive:sdk
 * @uses primitive:shared
 */
import type { QueryKey } from '@tanstack/react-query';
import type { Client } from '@template/sdk/generated/client';
import { client } from '@template/sdk/generated/client.gen';
import { serializeBracketQuery } from '@template/shared/bracketQuery';

export type BatchQuery = {
  readonly path: string;
  readonly queryKey: QueryKey;
};

type GetRequest = Parameters<Client['get']>[0];

const pathOfGetRequest = (request: GetRequest): string =>
  client.buildUrl({
    baseUrl: '',
    url: request.url,
    path: request.path,
    query: request.query,
    querySerializer: (query) => serializeBracketQuery(query).toString(),
  });

const recordingClient = (record: (request: GetRequest) => void): Client =>
  new Proxy(client, {
    get: (target, property, receiver) => {
      if (property !== 'get') return Reflect.get(target, property, receiver);
      return (request: GetRequest) => {
        record(request);
        return Promise.resolve({ data: undefined });
      };
    },
  });

export const batchQuery = <TOptions extends object>(
  sdkFunction: (options: TOptions & { client: Client }) => unknown,
  queryKeyOf: (options: TOptions) => QueryKey,
  options: TOptions,
): BatchQuery => {
  let path: string | undefined;
  void sdkFunction({
    ...options,
    client: recordingClient((request) => {
      path = pathOfGetRequest(request);
    }),
  });
  if (path === undefined) throw new Error('batchQuery takes a GET SDK function');
  return { path, queryKey: queryKeyOf(options) };
};
