/**
 * @atlas
 * @kind registry
 * @uses infrastructure:prisma
 */
import { type Condition, Operator } from '@inixiative/json-rules';
import type { ModelName } from '@template/db';
import { polymorphismRules } from '#/hooks/falsePolymorphism/toRules';
import { fullDelegateRules } from '#/hooks/rules/fullDelegateRules';
import { resourceBindingRules } from '#/hooks/rules/resourceBindingRules';

const both = (model: ModelName, rule: Condition): Condition =>
  polymorphismRules[model] ? { all: [polymorphismRules[model], rule] } : rule;

export const userTakesNoTenantAccess: Condition = {
  any: [
    { field: 'ownerModel', operator: Operator.notEquals, value: 'User' },
    {
      all: [
        { field: 'readAccess', operator: Operator.notEquals, value: 'tenant' },
        { field: 'operateAccess', operator: Operator.notEquals, value: 'tenant' },
      ],
    },
  ],
  error: 'User-owned records cannot use tenant access',
};

const identityResourceRequiresProjectIntegration: Condition = {
  any: [
    { field: 'isIdentity', operator: Operator.notEquals, value: true },
    { field: 'projectIntegrationId', operator: Operator.notEmpty, value: true },
  ],
  error: 'An identity ProjectIntegrationResource requires a ProjectIntegration',
};

export const RulesRegistry: Partial<Record<ModelName, Condition>> = {
  ...polymorphismRules,
  Integration: both('Integration', fullDelegateRules.Integration),
  Token: both('Token', fullDelegateRules.Token),
  Project: both('Project', userTakesNoTenantAccess),
  ProjectIntegrationResource: identityResourceRequiresProjectIntegration,
  ResourceBinding: both('ResourceBinding', resourceBindingRules),
  // Add additional rules here:
  // User: { field: 'name', operator: 'notEmpty', value: true, error: 'name required' },
};

const rulesCache = new Map<ModelName, Condition>();

export const clearRulesCache = (model?: ModelName): void => {
  if (model) rulesCache.delete(model);
  else rulesCache.clear();
};

export const setRulesCache = (model: ModelName, rule: Condition): void => {
  rulesCache.set(model, rule);
};

export const ruleForModel = (model: ModelName): Condition => {
  if (rulesCache.has(model)) return rulesCache.get(model)!;
  const rule = RulesRegistry[model] ?? true;
  rulesCache.set(model, rule);
  return rule;
};
