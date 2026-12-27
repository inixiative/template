/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, feature:customer
 * @uses primitive:sdk
 */
import type { PolymorphicPartyOf } from '@template/db/registries/falsePolymorphism';
import type { SearchableSelectOption } from '@template/ui/components/primitives/SearchableSelect';
import type { CustomerRelationshipRow } from '@template/ui/lib/customerRelationshipContextQueries';
import { compact } from 'es-toolkit';

export type CustomerRelationshipParty = PolymorphicPartyOf<'CustomerRelationship'>;

export const customerRelationshipOption = (
  customerRelationship: CustomerRelationshipRow,
  party: CustomerRelationshipParty,
): SearchableSelectOption | undefined => {
  const value = customerRelationship.id;
  const user = customerRelationship[`${party}User`];
  if (user) return { value, group: 'People', label: compact([user.name, user.email]).join(' · ') };

  const organization = customerRelationship[`${party}Organization`];
  if (organization) return { value, group: 'Organizations', label: organization.name };

  const space = customerRelationship[`${party}Space`];
  if (space) return { value, group: 'Spaces', label: `${space.name} · ${space.organization.name}` };
};
