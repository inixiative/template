import { graphqlConnectionKeys } from '@inixiative/api-client/graphql';
import { fetchAllApiPages } from '@inixiative/api-client/http/pagination';

const railwayPagination = {
  strategy: 'cursor',
  keys: graphqlConnectionKeys,
  pageSize: 100,
} as const;

export const fetchAllRailwayNodes = <Node>(
  fetchPage: (page: { after?: string; first: number }) => Promise<{ nodes: Node[] }>,
) =>
  fetchAllApiPages<unknown, Node>(railwayPagination, {
    fetchPage: (request) =>
      fetchPage({
        after: typeof request.after === 'string' ? request.after : undefined,
        first: Number(request.first),
      }),
  });
