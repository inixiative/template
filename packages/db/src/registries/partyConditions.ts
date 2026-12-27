/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Rule } from '@inixiative/json-rules';
import type {
  PolymorphicPartyOf,
  PolymorphicValue,
  PolymorphismRegistry,
} from '@template/db/registries/falsePolymorphism';
import { fieldIs, fieldIsEmpty, fieldIsOneOf } from '@template/shared/rules';

/** Every party in the registry: owner, source, target, resource, customer, provider and the rest. */
export type PolymorphicParty = PolymorphicPartyOf<keyof typeof PolymorphismRegistry>;

export const partyIs = (party: PolymorphicParty, model: PolymorphicValue, at = ''): Rule =>
  fieldIs(`${at}${party}Model`, model);

export const partyIsOneOf = (
  party: PolymorphicParty,
  models: readonly PolymorphicValue[],
  at = '',
): Rule => fieldIsOneOf(`${at}${party}Model`, models);

export const partyIsEmpty = (party: PolymorphicParty, at = ''): Rule =>
  fieldIsEmpty(`${at}${party}Model`);
