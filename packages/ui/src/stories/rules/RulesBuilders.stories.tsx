/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import type { Categorization, Condition, ValueExpression } from '@inixiative/json-rules';
import type { RuleBuilderSource } from '@inixiative/rules-builder';
import {
  CategorizationBuilder,
  RuleBuilder,
  ValueExpressionBuilder,
} from '@template/ui/components/rules';
import { useState } from 'react';

const accountMap: RuleBuilderSource['maps'][string] = {
  models: {
    Account: {
      fields: {
        tier: { kind: 'scalar', type: 'String' },
        seats: { kind: 'scalar', type: 'Int' },
        active: { kind: 'scalar', type: 'Boolean' },
        renewedAt: { kind: 'scalar', type: 'DateTime' },
        owner: { kind: 'object', type: 'User' },
        deals: { kind: 'object', type: 'Deal', isList: true },
      },
    },
    User: {
      fields: {
        email: { kind: 'scalar', type: 'String' },
      },
    },
    Deal: {
      fields: {
        amount: { kind: 'scalar', type: 'Float' },
        stage: { kind: 'scalar', type: 'String' },
      },
    },
  },
};

const accountSource: RuleBuilderSource = {
  mapName: 'app',
  model: 'Account',
  maps: { app: accountMap },
  narrowing: {
    root: {
      picks: ['tier', 'seats', 'active', 'renewedAt'],
      relations: {
        owner: { picks: ['email'] },
        deals: { picks: ['amount', 'stage'] },
      },
    },
  },
};

export const RuleBuilderStory = () => {
  const [rule, setRule] = useState<Condition>({
    all: [
      { field: 'active', operator: 'equals', value: true },
      { field: 'seats', operator: 'greaterThan', value: 10 },
    ],
  });

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 bg-background p-6 text-foreground">
      <h1 className="text-lg font-semibold">RuleBuilder</h1>
      <RuleBuilder source={accountSource} defaultValue={rule} onChange={setRule} />
      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
        {JSON.stringify(rule, null, 2)}
      </pre>
    </section>
  );
};

export const ValueExpressionBuilderStory = () => {
  const [expression, setExpression] = useState<ValueExpression>({
    if: { all: [{ field: 'seats', operator: 'greaterThan', value: 50 }] },
    then: { field: 'deals', aggregate: { mode: 'sum', field: 'amount' } },
    else: 0,
  });

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 bg-background p-6 text-foreground">
      <h1 className="text-lg font-semibold">ValueExpressionBuilder</h1>
      <ValueExpressionBuilder
        source={accountSource}
        defaultValue={expression}
        onChange={setExpression}
      />
      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
        {JSON.stringify(expression, null, 2)}
      </pre>
    </section>
  );
};

export const CategorizationBuilderStory = () => {
  const [categorization, setCategorization] = useState<Categorization>({
    cases: [
      {
        if: { all: [{ field: 'seats', operator: 'greaterThan', value: 100 }] },
        then: 'Enterprise',
      },
      {
        if: { all: [{ field: 'seats', operator: 'greaterThan', value: 10 }] },
        then: 'Growth',
      },
    ],
    default: 'Starter',
  });

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4 bg-background p-6 text-foreground">
      <h1 className="text-lg font-semibold">CategorizationBuilder</h1>
      <CategorizationBuilder
        source={accountSource}
        defaultValue={categorization}
        onChange={setCategorization}
      />
      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
        {JSON.stringify(categorization, null, 2)}
      </pre>
    </section>
  );
};
