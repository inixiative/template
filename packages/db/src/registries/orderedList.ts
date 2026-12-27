/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import { partyKeyColumns, polymorphicAxis } from '@template/db/registries/falsePolymorphism';
import { mapValues } from 'es-toolkit';

export type OrderedListConfig = Record<string, string[]>;
export type OrderedListRegistry = Record<string, OrderedListConfig>;

const contactOwnerFields = partyKeyColumns(polymorphicAxis('Contact', 'ownerModel'));

const resourceBindingScopeFields = [
  ...partyKeyColumns(polymorphicAxis('ResourceBinding', 'ownerModel')),
  ...partyKeyColumns(polymorphicAxis('ResourceBinding', 'targetModel')),
];

export const orderedListRegistry: OrderedListRegistry = {
  Contact: {
    position: [...contactOwnerFields, 'type'],
  },
  ResourceBinding: {
    order: [...resourceBindingScopeFields, 'bindingType'],
  },
};

export const orderedListFieldsByModel = (): Record<string, string[]> =>
  mapValues(orderedListRegistry, (config) => Object.keys(config));
