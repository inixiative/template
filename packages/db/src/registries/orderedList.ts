/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphicAxis, sideKeyColumns } from '@template/db/registries/falsePolymorphism';
import { mapValues } from 'lodash-es';

export type OrderedListConfig = Record<string, string[]>;
export type OrderedListRegistry = Record<string, OrderedListConfig>;

const contactOwnerFields = sideKeyColumns(polymorphicAxis('Contact', 'ownerModel'));

const resourceBindingResourceFields = sideKeyColumns(
  polymorphicAxis('ResourceBinding', 'resourceModel'),
);

export const orderedListRegistry: OrderedListRegistry = {
  Contact: {
    position: [...contactOwnerFields, 'type'],
  },
  ResourceBinding: {
    order: [...resourceBindingResourceFields, 'bindingType'],
  },
};

export const orderedListFieldsByModel = (): Record<string, string[]> =>
  mapValues(orderedListRegistry, (config) => Object.keys(config));
