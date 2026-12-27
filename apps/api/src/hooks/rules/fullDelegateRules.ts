/**
 * @atlas
 * @kind registry
 * @partOf primitive:authz
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import { fieldIsEmpty, fieldIsNot, fieldIsOneOf } from '@template/shared/rules';

const notFullOr = (condition: Condition, error: string): Condition => ({
  any: [fieldIsNot('full', true), condition],
  error,
});

const fullTakesNoRole = notFullOr(fieldIsEmpty('role'), 'full takes no role');

const fullOnlyOn = (owners: string[]): Condition =>
  notFullOr(fieldIsOneOf('ownerModel', owners), `full only on a delegate of ${owners.join(', ')}`);

export const fullDelegateRules = {
  Integration: { all: [fullTakesNoRole, fullOnlyOn(['User', 'OrganizationUser', 'SpaceUser'])] },
  Token: {
    all: [fullTakesNoRole, fullOnlyOn(['User', 'OrganizationUser', 'SpaceUser', 'Integration'])],
  },
} satisfies Record<string, Condition>;
