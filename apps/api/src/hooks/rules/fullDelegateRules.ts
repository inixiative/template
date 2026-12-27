/**
 * @atlas
 * @kind registry
 * @partOf primitive:authz
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import type { PolymorphicValue } from '@template/db/registries/falsePolymorphism';
import { partyIsOneOf } from '@template/db/registries/partyConditions';
import { fieldIsEmpty, fieldIsNot } from '@template/shared/rules';

const notFullOr = (condition: Condition, error: string): Condition => ({
  any: [fieldIsNot('full', true), condition],
  error,
});

const fullTakesNoRole = notFullOr(fieldIsEmpty('role'), 'full takes no role');

const fullOnlyOn = (owners: PolymorphicValue[]): Condition =>
  notFullOr(partyIsOneOf('owner', owners), `full only on a delegate of ${owners.join(', ')}`);

export const fullDelegateRules = {
  Integration: { all: [fullTakesNoRole, fullOnlyOn(['User', 'OrganizationUser', 'SpaceUser'])] },
  Token: {
    all: [fullTakesNoRole, fullOnlyOn(['User', 'OrganizationUser', 'SpaceUser', 'Integration'])],
  },
} satisfies Record<string, Condition>;
