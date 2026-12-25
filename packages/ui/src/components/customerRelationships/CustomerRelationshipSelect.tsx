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
import { useAppStore } from '@template/ui/store';
import { compact, difference, sortBy } from 'es-toolkit';
import { useState } from 'react';

type CustomerRelationshipSelectProps = SearchableSelectValueProps &
  Pick<SearchableSelectProps, 'placeholder' | 'disabled' | 'className' | 'id' | 'aria-label'> & {
    side: CustomerRelationshipSide;
  };

const inlineErrors = { throwOnError: false, meta: { skipErrorToast: true } } as const;

const groupOrder = [undefined, 'People', 'Organizations', 'Spaces'];

export const CustomerRelationshipSelect = ({
  side,
  placeholder = `Choose a ${side}`,
  ...props
}: CustomerRelationshipSelectProps) => {
  const context = useAppStore((state) => state.tenant.context);
  const [search, setSearch] = useState('');
  const { data, error, isLoading } = useQuery({
    ...customerRelationshipContextQueries(context, { search: search || undefined })[`${side}s`],
    ...inlineErrors,
  });
  const listed = (data?.data ?? []).map((row) => customerRelationshipOption(row, side));

  const unlistedIds = difference(
    compact(castArray(props.value)),
    listed.map(({ value }) => value),
  );
  const unlistedQueries = unlistedIds.map((id) => ({
    ...apiBatchQuery(customerRelationshipRead<true>, { path: { id } }),
    ...inlineErrors,
  }));
  usePrefetchBatchQueries(unlistedQueries);
  const unlistedReads = useQueries({ queries: unlistedQueries });
  const unlisted = unlistedReads.flatMap((read, index) => {
    if (read.isPending) return [];
    return customerRelationshipOption(read.data?.data ?? { id: unlistedIds[index] }, side);
  });

  const total = data?.pagination.total ?? 0;
  const statusText = () => {
    if (error) return `Could not load ${side}s. ${describeError(error).message}`;
    if (total > listed.length)
      return `Showing ${listed.length} of ${total}. Search to find others.`;
  };

  return (
    <SearchableSelect
      {...props}
      options={sortBy(search ? listed : [...listed, ...unlisted], [
        ({ group }) => groupOrder.indexOf(group),
      ])}
      onSearch={setSearch}
      isLoading={isLoading}
      placeholder={unlistedReads.some((read) => read.isPending) ? 'Loading…' : placeholder}
      searchPlaceholder="Search by name or email…"
      emptyText={`No ${side}s found.`}
      statusText={statusText()}
    />
  );
};
