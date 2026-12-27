/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui, feature:customer
 * @uses none
 */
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
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useCustomerRelationshipOptionsById } from '@template/ui/hooks/useCustomerRelationshipOptionsById';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import {
  type CustomerRelationshipPage,
  customerRelationshipContextQueries,
} from '@template/ui/lib/customerRelationshipContextQueries';
import { useAppStore } from '@template/ui/store';
import { compact, difference, sortBy } from 'es-toolkit';
import { useState } from 'react';

type CustomerRelationshipSelectProps = SearchableSelectValueProps &
  Pick<SearchableSelectProps, 'placeholder' | 'disabled' | 'className' | 'id' | 'aria-label'> & {
    party: CustomerRelationshipParty;
  };

const groupOrder = ['People', 'Organizations', 'Spaces'];

const customerRelationshipList = (
  page: CustomerRelationshipPage,
  party: CustomerRelationshipParty,
) => {
  const options = compact(page.data.map((row) => customerRelationshipOption(row, party)));
  const { total } = page.pagination;
  const hasMore = total > page.data.length;
  return {
    options: sortBy(options, [({ group }) => groupOrder.indexOf(group ?? '')]),
    statusText: hasMore
      ? `Showing ${options.length} of ${total}. Search to find others.`
      : undefined,
  };
};

export const CustomerRelationshipSelect = ({
  party,
  placeholder = `Choose a ${party}`,
  ...props
}: CustomerRelationshipSelectProps) => {
  const context = useAppStore((state) => state.tenant.context);
  const [search, setSearch] = useState('');
  const queries = customerRelationshipContextQueries(context, { search: search || undefined });
  const listQuery = queries[`${party}s`];
  const page = useLoadedData(listQuery);
  const list = page && customerRelationshipList(page, party);

  const listedIds = (list?.options ?? []).map(({ value }) => value);
  const unlistedIds = search ? [] : difference(compact(castArray(props.value)), listedIds);
  const unlisted = useCustomerRelationshipOptionsById(party, unlistedIds);

  return (
    <SearchableSelect
      {...props}
      options={list?.options}
      selectedOptions={unlisted.options}
      statusText={list?.statusText}
      onSearch={setSearch}
      wrapList={(rows) => (
        <Skeleton query={listQuery} errorMessage={`Could not load ${party}s`}>
          {() => rows}
        </Skeleton>
      )}
      placeholder={unlisted.isLoading ? 'Loading…' : placeholder}
      searchPlaceholder="Search by name or email…"
      emptyText={`No ${party}s found.`}
    />
  );
};
