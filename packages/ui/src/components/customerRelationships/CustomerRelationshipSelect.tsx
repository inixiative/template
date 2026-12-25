/**
 * @atlas
 * @kind component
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
import {
  SearchableSelect,
  type SearchableSelectProps,
  type SearchableSelectValueProps,
} from '@template/ui/components/primitives/SearchableSelect';
import { apiBatchQuery, usePrefetchBatchQueries } from '@template/ui/lib/batch';
import { customerRelationshipContextQueries } from '@template/ui/lib/customerRelationshipContextQueries';
import { describeError } from '@template/ui/lib/describeError';
import { isRefusedRead } from '@template/ui/lib/isRefusedRead';
import { useAppStore } from '@template/ui/store';
import { compact, difference, sortBy } from 'es-toolkit';
import { useState } from 'react';

type CustomerRelationshipSelectProps = SearchableSelectValueProps &
  Pick<SearchableSelectProps, 'placeholder' | 'disabled' | 'className' | 'id' | 'aria-label'> & {
    party: CustomerRelationshipParty;
  };

const inlineErrorQueryOptions = { throwOnError: false, meta: { skipErrorToast: true } };

const shouldReadAgain = ({ state }: Pick<Query, 'state'>) => !isRefusedRead(state.error);

const groupOrder = [undefined, 'People', 'Organizations', 'Spaces'];

export const CustomerRelationshipSelect = ({
  party,
  placeholder = `Choose a ${party}`,
  ...props
}: CustomerRelationshipSelectProps) => {
  const context = useAppStore((state) => state.tenant.context);
  const [search, setSearch] = useState('');
  const list = useQuery({
    ...customerRelationshipContextQueries(context, { search: search || undefined })[`${party}s`],
    ...inlineErrorQueryOptions,
  });
  const listedRows = list.data?.data ?? [];
  const listedOptions = compact(listedRows.map((row) => customerRelationshipOption(row, party)));

  const listedIds = listedOptions.map(({ value }) => value);
  const unlistedIds = search ? [] : difference(compact(castArray(props.value)), listedIds);
  const unlistedQueries = unlistedIds.map((id) => ({
    ...apiBatchQuery(customerRelationshipRead<true>, { path: { id } }),
    ...inlineErrorQueryOptions,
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
    if (list.error) return `Could not load ${party}s. ${describeError(list.error).message}`;
    const total = list.data?.pagination.total ?? 0;
    if (total > listedRows.length)
      return `Showing ${listedOptions.length} of ${total}. Search to find others.`;
  };

  return (
    <SearchableSelect
      {...props}
      options={sortBy(
        [...listedOptions, ...unlistedOptions],
        [({ group }) => groupOrder.indexOf(group)],
      )}
      onSearch={setSearch}
      isLoading={list.isLoading}
      placeholder={unlistedReads.some(({ isPending }) => isPending) ? 'Loading…' : placeholder}
      searchPlaceholder="Search by name or email…"
      emptyText={`No ${party}s found.`}
      statusText={statusText()}
    />
  );
};
