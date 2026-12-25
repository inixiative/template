/**
 * @atlas
 * @kind component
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
import { customerRelationshipContextQueries } from '@template/ui/lib/customerRelationshipContextQueries';
import { useAppStore } from '@template/ui/store';
import { compact, difference, sortBy } from 'es-toolkit';
import { useState } from 'react';

type CustomerRelationshipSelectProps = SearchableSelectValueProps &
  Pick<SearchableSelectProps, 'placeholder' | 'disabled' | 'className' | 'id' | 'aria-label'> & {
    party: CustomerRelationshipParty;
  };

const groupOrder = [undefined, 'People', 'Organizations', 'Spaces'];

export const CustomerRelationshipSelect = ({
  party,
  placeholder = `Choose a ${party}`,
  ...props
}: CustomerRelationshipSelectProps) => {
  const context = useAppStore((state) => state.tenant.context);
  const [search, setSearch] = useState('');
  const listQuery = customerRelationshipContextQueries(context, { search: search || undefined })[
    `${party}s`
  ];
  const list = useLoadedData(listQuery);
  const listed = compact((list?.data ?? []).map((row) => customerRelationshipOption(row, party)));

  const listedIds = listed.map(({ value }) => value);
  const unlistedIds = search ? [] : difference(compact(castArray(props.value)), listedIds);
  const unlisted = useCustomerRelationshipOptionsById(party, unlistedIds);

  const hasMore = list && list.pagination.total > list.data.length;

  return (
    <SearchableSelect
      {...props}
      options={
        list && sortBy([...listed, ...unlisted.options], [({ group }) => groupOrder.indexOf(group)])
      }
      selectedOptions={unlisted.options}
      onSearch={setSearch}
      wrapList={(options) => (
        <Skeleton query={listQuery} errorMessage={`Could not load ${party}s`}>
          {() => options}
        </Skeleton>
      )}
      placeholder={unlisted.isLoading ? 'Loading…' : placeholder}
      searchPlaceholder="Search by name or email…"
      emptyText={`No ${party}s found.`}
      statusText={
        hasMore
          ? `Showing ${listed.length} of ${list.pagination.total}. Search to find others.`
          : undefined
      }
    />
  );
};
