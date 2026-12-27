/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui, feature:customer
 * @uses primitive:sdk, primitive:batch
 */
import { type Query, useQueries } from '@tanstack/react-query';
import { customerRelationshipRead } from '@template/sdk';
import {
  type CustomerRelationshipParty,
  customerRelationshipOption,
} from '@template/ui/components/customerRelationships/customerRelationshipOption';
import { apiBatchQuery, usePrefetchBatchQueries } from '@template/ui/lib/batch';
import { isRefusedRead } from '@template/ui/lib/isRefusedRead';

const shouldReadAgain = ({ state }: Pick<Query, 'state'>) => !isRefusedRead(state.error);

export const useCustomerRelationshipOptionsById = (
  party: CustomerRelationshipParty,
  ids: string[],
) => {
  const queries = ids.map((id) => ({
    ...apiBatchQuery(customerRelationshipRead<true>, { path: { id } }),
    meta: { skipErrorToast: true },
    enabled: shouldReadAgain,
  }));
  const reads = useQueries({ queries });
  usePrefetchBatchQueries(queries.filter((_query, index) => !reads[index]?.error));

  const options = reads.flatMap(({ data, error }, index) => {
    const option = data && customerRelationshipOption(data.data, party);
    if (option) return option;
    if (!data && !error) return [];
    const isUnavailable = data || isRefusedRead(error);
    const label = isUnavailable ? `Unavailable ${party}` : `Could not load ${party}`;
    return { value: ids[index], label };
  });
  return { options, isLoading: reads.some(({ isPending }) => isPending) };
};
