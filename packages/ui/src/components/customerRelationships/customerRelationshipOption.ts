/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui, feature:customer
 * @uses primitive:sdk
 */
import type { SearchableSelectOption } from '@template/ui/components/primitives/SearchableSelect';
import type { CustomerRelationshipRow } from '@template/ui/lib/customerRelationshipContextQueries';
import { compact } from 'es-toolkit';

export type CustomerRelationshipSide = 'customer' | 'provider';

export const customerRelationshipOption = (
  customerRelationship: CustomerRelationshipRow,
  side: CustomerRelationshipSide,
): SearchableSelectOption => {
  const value = customerRelationship.id;
  const user = customerRelationship[`${side}User`];
  if (user) return { value, group: 'People', label: compact([user.name, user.email]).join(' · ') };

  const organization = customerRelationship[`${side}Organization`];
  if (organization) return { value, group: 'Organizations', label: organization.name };

  const space = customerRelationship[`${side}Space`];
  if (space) return { value, group: 'Spaces', label: `${space.name} · ${space.organization.name}` };

  return { value, label: `Unavailable ${side}` };
};
