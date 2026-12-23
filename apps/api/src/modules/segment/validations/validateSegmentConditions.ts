/**
 * @atlas
 * @kind validator
 * @partOf feature:segment
 * @uses infrastructure:prisma, primitive:errors
 */
import type { Condition } from '@inixiative/json-rules';
import {
  dynamicRuleReferences,
  RuleValidationError,
  ruleReferences,
  validateRuleForLens,
} from '@template/db';
import type { ProviderModel } from '@template/db/generated/client/enums';
import { makeError } from '#/lib/errors';
import { customerRelationshipLens } from '#/modules/customerRelationship/lib/lenses/customerRelationshipLens';
import { resolvedCustomerRelationshipLens } from '#/modules/customerRelationship/lib/resolvedCustomerRelationshipLens';

const PROBE_OWNER_ID = '00000000-0000-7000-8000-000000000000';

const invalidSegmentConditionsError = (errors: string[]) =>
  makeError({ status: 422, message: `Invalid segment conditions: ${errors.join('; ')}` });

export const validateSegmentConditions = (
  rawConditions: unknown,
  ownerModel: ProviderModel,
  options: { selfId?: string } = {},
): Condition => {
  let conditions: Condition;
  try {
    conditions = validateRuleForLens(rawConditions, customerRelationshipLens, {
      compileWith: resolvedCustomerRelationshipLens(ownerModel, PROBE_OWNER_ID),
    });
  } catch (error) {
    if (error instanceof RuleValidationError) throw invalidSegmentConditionsError(error.errors);
    throw error;
  }
  const dynamic = dynamicRuleReferences(customerRelationshipLens, conditions);
  if (dynamic.length)
    throw invalidSegmentConditionsError(
      dynamic.map(
        (reference) =>
          `${reference.path}: names a ${reference.model} by a value read at evaluation; name it by id`,
      ),
    );
  const referencesItself = ruleReferences(customerRelationshipLens, conditions).some(
    (reference) => reference.model === 'Segment' && reference.id === options.selfId,
  );
  if (referencesItself)
    throw invalidSegmentConditionsError(['a segment cannot reference its own membership']);
  return conditions;
};
