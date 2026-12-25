/**
 * @atlas
 * @kind component
 * @partOf primitive:ui, feature:customer
 * @uses primitive:sdk, primitive:batch
 */
import { useQueries, useQuery } from '@tanstack/react-query';
import { customerRelationshipRead } from '@template/sdk';
import { castArray } from '@template/shared/utils/castArray';
import {
  type CustomerRelationshipSide,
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
import { isRefusedError } from '@template/ui/lib/isRefusedError';
import { useAppStore } from '@template/ui/store';
import { compact, difference, sortBy } from 'es-toolkit';
import { useState } from 'react';

type CustomerRelationshipSelectProps = SearchableSelectValueProps &
  Pick<SearchableSelectProps, 'placeholder' | 'disabled' | 'className' | 'id' | 'aria-label'> & {
    side: CustomerRelationshipSide;
  };

const inlineErrorQueryOptions = { throwOnError: false, meta: { skipErrorToast: true } };

const groupOrder = [undefined, 'People', 'Organizations', 'Spaces'];

export const CustomerRelationshipSelect = ({
  side,
  placeholder = `Choose a ${side}`,
  ...props
}: CustomerRelationshipSelectProps) => {
  const context = useAppStore((state) => state.tenant.context);
  const [search, setSearch] = useState('');
  const list = useQuery({
    ...customerRelationshipContextQueries(context, { search: search || undefined })[`${side}s`],
    ...inlineErrorQueryOptions,
  });
  const listedOptions = (list.data?.data ?? []).map((row) => customerRelationshipOption(row, side));

  const listedIds = listedOptions.map(({ value }) => value);
  const unlistedIds = search ? [] : difference(compact(castArray(props.value)), listedIds);
  const unlistedQueries = unlistedIds.map((id) => ({
    ...apiBatchQuery(customerRelationshipRead<true>, { path: { id } }),
    ...inlineErrorQueryOptions,
  }));
  usePrefetchBatchQueries(unlistedQueries);
  const unlistedReads = useQueries({ queries: unlistedQueries });
  const failedRead = unlistedReads.find(({ error }) => error && !isRefusedError(error));
  const unlistedOptions = unlistedReads.flatMap(({ data, error, errorUpdatedAt }, index) => {
    if (data) return customerRelationshipOption(data.data, side);
    const isRefetchingAfterError = !error && errorUpdatedAt > 0;
    if (isRefusedError(error) || isRefetchingAfterError)
      return customerRelationshipOption({ id: unlistedIds[index] }, side);
    return [];
  });

  const placeholderText = () => {
    if (unlistedReads.some(({ isPending }) => isPending)) return 'Loading…';
    return failedRead ? `Could not load ${side}` : placeholder;
  };

  const statusText = () => {
    const error = list.error ?? failedRead?.error;
    if (error) return `Could not load ${side}s. ${describeError(error).message}`;
    const total = list.data?.pagination.total ?? 0;
    if (total > listedOptions.length)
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
      placeholder={placeholderText()}
      searchPlaceholder="Search by name or email…"
      emptyText={`No ${side}s found.`}
      statusText={statusText()}
    />
  );
};
