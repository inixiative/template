/**
 * @atlas
 * @kind component
 * @partOf primitive:ui, feature:customer
 * @uses none
 */
import type { CustomerRelationshipParty } from '@template/ui/components/customerRelationships/customerRelationshipOption';
import {
  SearchableSelect,
  type SearchableSelectProps,
  type SearchableSelectValueProps,
} from '@template/ui/components/primitives/SearchableSelect';
import { useCustomerRelationshipOptions } from '@template/ui/hooks/useCustomerRelationshipOptions';

type CustomerRelationshipSelectProps = SearchableSelectValueProps &
  Pick<SearchableSelectProps, 'placeholder' | 'disabled' | 'className' | 'id' | 'aria-label'> & {
    party: CustomerRelationshipParty;
  };

export const CustomerRelationshipSelect = ({
  party,
  placeholder = `Choose a ${party}`,
  ...props
}: CustomerRelationshipSelectProps) => {
  const { isLoadingSelected, ...lookup } = useCustomerRelationshipOptions(party, props.value);

  return (
    <SearchableSelect
      {...props}
      {...lookup}
      placeholder={isLoadingSelected ? 'Loading…' : placeholder}
      searchPlaceholder="Search by name or email…"
      emptyText={`No ${party}s found.`}
    />
  );
};
