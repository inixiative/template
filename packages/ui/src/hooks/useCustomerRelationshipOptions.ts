/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui, feature:customer
 * @uses primitive:sdk, primitive:batch
 */
import { type Query, useQueries, useQuery } from '@tanstack/react-query';
import { customerRelationshipRead } from '@template/sdk';
import { castArray } from '@template/shared/utils/castArray';
import {
  type CustomerRelationshipParty,
  customerRelationshipOption,
} from '@template/ui/components/customerRelationships/customerRelationshipOption';
import type { SearchableSelectValueProps } from '@template/ui/components/primitives/SearchableSelect';
import { apiBatchQuery, usePrefetchBatchQueries } from '@template/ui/lib/batch';
import { customerRelationshipContextQueries } from '@template/ui/lib/customerRelationshipContextQueries';
import { describeError } from '@template/ui/lib/describeError';
import { describeGuidance } from '@template/ui/lib/describeGuidance';
import { isRefusedRead } from '@template/ui/lib/isRefusedRead';
import { useAppStore } from '@template/ui/store';
import { compact, difference, sortBy } from 'es-toolkit';
import { useState } from 'react';

const meta = { skipErrorToast: true };

const shouldReadAgain = ({ state }: Pick<Query, 'state'>) => !isRefusedRead(state.error);

const groupOrder = [undefined, 'People', 'Organizations', 'Spaces'];

export const useCustomerRelationshipOptions = (
  party: CustomerRelationshipParty,
  value: SearchableSelectValueProps['value'],
) => {
  const context = useAppStore((state) => state.tenant.context);
  const [search, setSearch] = useState('');
  const list = useQuery({
    ...customerRelationshipContextQueries(context, { search: search || undefined })[`${party}s`],
    meta,
  });
  const listedRows = list.data?.data ?? [];
  const listedOptions = compact(listedRows.map((row) => customerRelationshipOption(row, party)));

  const listedIds = listedOptions.map((option) => option.value);
  const unlistedIds = search ? [] : difference(compact(castArray(value)), listedIds);
  const unlistedQueries = unlistedIds.map((id) => ({
    ...apiBatchQuery(customerRelationshipRead<true>, { path: { id } }),
    meta,
    enabled: shouldReadAgain,
  }));
  const unlistedReads = useQueries({ queries: unlistedQueries });
  usePrefetchBatchQueries(unlistedQueries.filter((_query, index) => !unlistedReads[index]?.error));
  const unlistedOptions = unlistedReads.flatMap(({ data, error }, index) => {
    const option = data && customerRelationshipOption(data.data, party);
    if (option) return option;
    if (!data && !error) return [];
    const isUnavailable = data || isRefusedRead(error);
    const label = isUnavailable ? `Unavailable ${party}` : `Could not load ${party}`;
    return { value: unlistedIds[index], label };
  });

  const statusText = () => {
    if (list.error) {
      const { message } = describeError(list.error);
      return `Could not load ${party}s. ${describeGuidance(list.error)?.message ?? message}`;
    }
    const total = list.data?.pagination.total ?? 0;
    if (total > listedRows.length)
      return `Showing ${listedOptions.length} of ${total}. Search to find others.`;
  };

  return {
    options: sortBy(
      [...listedOptions, ...unlistedOptions],
      [({ group }) => groupOrder.indexOf(group)],
    ),
    onSearch: setSearch,
    isLoading: list.isLoading,
    isLoadingSelected: unlistedReads.some(({ isPending }) => isPending),
    statusText: statusText(),
  };
};
