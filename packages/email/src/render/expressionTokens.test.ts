import { describe, expect, it } from 'bun:test';
import type { FieldMap } from '@inixiative/field-map';
import { createLens, Operator } from '@inixiative/json-rules';
import {
  collectRules,
  expressionTokenAt,
  isStructurallyBalanced,
  RESERVED_BINDING_NAMES,
} from '@template/email/render/conditionParser';
import type { RenderIssue } from '@template/email/render/evaluateTemplate';
import { interpolate } from '@template/email/render/interpolate';
import {
  collectHydrationPaths,
  contentRuleReferences,
  type EmailLens,
  OPAQUE_SLOT,
  systemFieldsSlotLens,
} from '@template/email/rules';
import { conditionIssues } from '@template/email/validations/validateConditions';
import { tokenIssues } from '@template/email/validations/validateTokens';

const map: FieldMap = {
  models: {
    User: {
      fields: {
        id: { kind: 'scalar', type: 'String', isRequired: true, isId: true },
        name: { kind: 'scalar', type: 'String', isRequired: true },
        phone: { kind: 'scalar', type: 'String', isRequired: false },
        secretNote: { kind: 'scalar', type: 'String', isRequired: false },
        score: { kind: 'scalar', type: 'Int', isRequired: true },
        createdAt: { kind: 'scalar', type: 'DateTime', isRequired: true },
        account: { kind: 'object', type: 'Account', isRequired: false },
        orders: { kind: 'object', type: 'Order', isList: true },
        tagAttachments: { kind: 'object', type: 'TagAttachment', isList: true },
        tags: { kind: 'scalar', type: 'String', isList: true },
      },
    },
    Account: {
      fields: {
        id: { kind: 'scalar', type: 'String', isRequired: true, isId: true },
        plan: { kind: 'scalar', type: 'String', isRequired: true },
      },
    },
    Order: {
      fields: {
        id: { kind: 'scalar', type: 'String', isRequired: true, isId: true },
        label: { kind: 'scalar', type: 'String', isRequired: true },
        amount: { kind: 'scalar', type: 'Int', isRequired: true },
        status: { kind: 'scalar', type: 'String', isRequired: true },
        createdAt: { kind: 'scalar', type: 'DateTime', isRequired: true },
        deletedAt: { kind: 'scalar', type: 'DateTime', isRequired: false },
      },
    },
    TagAttachment: {
      fields: {
        id: { kind: 'scalar', type: 'String', isRequired: true, isId: true },
        deletedAt: { kind: 'scalar', type: 'DateTime', isRequired: false },
        tag: {
          kind: 'object',
          type: 'Tag',
          isRequired: true,
          relationName: 'TagAttachment_tag',
        },
      },
    },
    Tag: {
      fields: {
        id: { kind: 'scalar', type: 'String', isRequired: true, isId: true },
        name: { kind: 'scalar', type: 'String', isRequired: true },
        tagAttachments: {
          kind: 'object',
          type: 'TagAttachment',
          isList: true,
          relationName: 'TagAttachment_tag',
        },
      },
    },
    Organization: {
      fields: {
        id: { kind: 'scalar', type: 'String', isRequired: true, isId: true },
        name: { kind: 'scalar', type: 'String', isRequired: true },
      },
    },
  },
};

const lens: EmailLens = {
  recipient: {
    parent: createLens({ maps: { prisma: map }, mapName: 'prisma', model: 'User' }),
    root: {
      picks: ['id', 'name', 'phone', 'score', 'createdAt', 'tags'],
      relations: {
        account: { picks: ['id', 'plan'] },
        orders: {
          picks: ['id', 'label', 'amount', 'status', 'createdAt'],
          where: { field: 'deletedAt', operator: Operator.notExists },
        },
        tagAttachments: {
          picks: ['id'],
          where: { field: 'deletedAt', operator: Operator.notExists },
          relations: {
            tag: {
              picks: ['id', 'name'],
              sources: { id: { label: 'name' } },
            },
          },
        },
      },
    },
  },
  sender: {
    parent: createLens({ maps: { prisma: map }, mapName: 'prisma', model: 'Organization' }),
    root: { picks: ['id', 'name'] },
  },
  data: OPAQUE_SLOT,
  system: systemFieldsSlotLens(),
};

const renderWith = (
  template: string,
  variables: Parameters<typeof interpolate>[1],
  opts: Partial<Parameters<typeof interpolate>[3]> = {},
) => {
  const issues: RenderIssue[] = [];
  const output = interpolate(template, variables, (issue) => issues.push(issue), {
    lens,
    now: new Date('2027-01-15T12:00:00Z'),
    ...opts,
  });
  return { output, issues };
};

const baseRecipient = {
  id: 'u-1',
  name: 'Ada <Admin>',
  score: 25,
  createdAt: new Date('2026-06-01T00:00:00Z'),
  orders: [
    {
      id: 'o-1',
      label: 'Starter',
      amount: 100,
      status: 'paid',
      createdAt: new Date('2026-07-01T00:00:00Z'),
      deletedAt: null,
    },
    {
      id: 'o-2',
      label: 'Pro <Plan>',
      amount: 250,
      status: 'paid',
      createdAt: new Date('2026-08-01T00:00:00Z'),
      deletedAt: null,
    },
    {
      id: 'o-3',
      label: 'Draft',
      amount: 999,
      status: 'draft',
      createdAt: new Date('2026-09-01T00:00:00Z'),
      deletedAt: null,
    },
    {
      id: 'o-4',
      label: 'Deleted',
      amount: 5000,
      status: 'paid',
      createdAt: new Date('2026-10-01T00:00:00Z'),
      deletedAt: new Date('2026-10-02T00:00:00Z'),
    },
  ],
  tagAttachments: [
    { id: 'ta-1', deletedAt: null, tag: { id: 'tag-vip', name: 'VIP' } },
    { id: 'ta-2', deletedAt: null, tag: { id: 'tag-beta', name: 'Beta & Co' } },
    {
      id: 'ta-3',
      deletedAt: new Date('2026-11-01T00:00:00Z'),
      tag: { id: 'tag-gone', name: 'Removed' },
    },
  ],
};

describe('expression tokens — grammar, keywords, and block isolation', () => {
  it('reserves value and categorize as grammar keywords', () => {
    expect(RESERVED_BINDING_NAMES.has('value')).toBe(true);
    expect(RESERVED_BINDING_NAMES.has('categorize')).toBe(true);

    expect(
      conditionIssues('{{#each recipient.orders as=value}}{{value.label}}{{/each}}', { lens }).map(
        (i) => i.message,
      )[0],
    ).toContain('reserved');
    expect(
      conditionIssues('{{#each recipient.orders as=categorize}}{{categorize.label}}{{/each}}', {
        lens,
      }).map((i) => i.message)[0],
    ).toContain('reserved');
  });

  it('isolates braces, block tags, and system tokens inside JSON strings and join=', () => {
    const content =
      '{{#if rule={"field":"recipient.name","operator":"exists"}}}' +
      '{{value {"list":["{{/if}}","{{system.now}}","a}}b"]} join=" {{/each}} "}}' +
      '{{/if}}';

    expect(isStructurallyBalanced(content)).toBe(true);
    expect(tokenIssues(content, { lens })).toEqual([]);
    expect(conditionIssues(content, { lens })).toEqual([]);

    const { output, issues } = renderWith(content, { recipient: { name: 'Ada' } });
    expect(issues).toEqual([]);
    expect(output).toBe('{{/if}} {{/each}} {{system.now}} {{/each}} a}}b');
  });

  it('diagnoses malformed syntax, duplicate or unquoted join=, and unknown attributes', () => {
    expect(expressionTokenAt('{{value }}', 0)?.errors).toEqual(['is missing an expression']);
    expect(expressionTokenAt('{{categorize }}', 0)?.errors).toEqual([
      'is missing a categorization',
    ]);
    expect(expressionTokenAt('{{categorize ["not","obj"]}}', 0)?.errors?.[0]).toContain(
      'must be a JSON object',
    );
    expect(expressionTokenAt('{{value {"value":1} join=,}}', 0)?.errors?.[0]).toContain(
      'double-quoted string',
    );
    expect(expressionTokenAt('{{value ["a"] join=", " join=";"}}', 0)?.errors).toContain(
      'has duplicate join= attribute',
    );
    expect(expressionTokenAt('{{value ["a"] join=", " extra="x"}}', 0)?.errors).toContain(
      'has unknown extra= attribute',
    );
    expect(expressionTokenAt('{{value {"value":1}extra}}', 0)?.errors?.[0]).toContain(
      'unexpected "extra"',
    );
  });
});

describe('expression tokens — save-time validation, rule refs, and hydration', () => {
  it('rejects DateTime outputs and points authors to {{datetime}}', () => {
    const valueDate = tokenIssues('{{value {"path":"system.now"}}}', { lens });
    expect(valueDate.map((i) => i.message)[0]).toContain('{{datetime ...}}');

    const dateExpr = tokenIssues('{{value {"ahead":{"days":7}}}}', { lens });
    expect(dateExpr.map((i) => i.message)[0]).toContain('{{datetime ...}}');

    const maxDate = tokenIssues(
      '{{value {"field":"recipient.orders","aggregate":{"mode":"max","field":"createdAt"}}}}',
      { lens },
    );
    expect(maxDate.map((i) => i.message)[0]).toContain('{{datetime ...}}');

    const catDate = tokenIssues(
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.score","operator":"greaterThan","value":0},"then":{"path":"recipient.createdAt"}}],"default":{"path":"system.now"}}}}',
      { lens },
    );
    expect(catDate.map((i) => i.message)[0]).toContain('{{datetime ...}}');
  });

  it('requires join= for list outputs and refuses join= for scalar outputs', () => {
    const listNoJoin = tokenIssues('{{value ["a","b"]}}', { lens });
    expect(listNoJoin.map((i) => i.message)[0]).toContain('add join=", "');

    expect(tokenIssues('{{value ["a","b"] join=", "}}', { lens })).toEqual([]);

    const distinctNoJoin = tokenIssues(
      '{{value {"field":"recipient.tagAttachments","aggregate":{"mode":"distinct","field":"tag.name"}}}}',
      { lens },
    );
    expect(distinctNoJoin.map((i) => i.message)[0]).toContain('add join=", "');
    expect(
      tokenIssues(
        '{{value {"field":"recipient.tagAttachments","aggregate":{"mode":"distinct","field":"tag.name"}} join=", "}}',
        { lens },
      ),
    ).toEqual([]);

    const catAllNoJoin = tokenIssues(
      '{{categorize {"match":"all","cases":[{"if":{"field":"recipient.score","operator":"greaterThan","value":10},"then":"VIP"}]}}}',
      { lens },
    );
    expect(catAllNoJoin.map((i) => i.message)[0]).toContain('add join=", "');
    expect(
      tokenIssues(
        '{{categorize {"match":"all","cases":[{"if":{"field":"recipient.score","operator":"greaterThan","value":10},"then":"VIP"}]} join=", "}}',
        { lens },
      ),
    ).toEqual([]);

    const scalarWithJoin = tokenIssues('{{value {"path":"recipient.name"} join=", "}}', { lens });
    expect(scalarWithJoin.map((i) => i.message)[0]).toContain('remove join=');
  });

  it('allows nullable expressions and fallbacks at save and renders null/no-match as empty string', () => {
    const noDefaultCat =
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.score","operator":"greaterThan","value":10},"then":"VIP"}]}}}';
    expect(tokenIssues(noDefaultCat, { lens })).toEqual([]);

    const phoneFallback =
      '{{value {"if":{"field":"recipient.phone","operator":"exists"},"then":{"path":"recipient.phone"},"else":"n/a"}}}';
    expect(tokenIssues(phoneFallback, { lens })).toEqual([]);

    const maxAmount =
      '{{value {"field":"recipient.orders","aggregate":{"mode":"max","field":"amount"}}}}';
    expect(tokenIssues(maxAmount, { lens })).toEqual([]);

    const noMatch = renderWith(noDefaultCat, { recipient: { ...baseRecipient, score: 0 } });
    expect(noMatch.issues).toEqual([]);
    expect(noMatch.output).toBe('');

    const missingPhone = renderWith(phoneFallback, {
      recipient: { ...baseRecipient, phone: null },
    });
    expect(missingPhone.issues).toEqual([]);
    expect(missingPhone.output).toBe('n/a');

    const emptyMax = renderWith(maxAmount, { recipient: { ...baseRecipient, orders: [] } });
    expect(emptyMax.issues).toEqual([]);
    expect(emptyMax.output).toBe('');
  });

  it('refuses hidden fields, bindings, object literals, and prototype keys', () => {
    const hiddenPath = tokenIssues('{{value {"path":"recipient.secretNote"}}}', { lens });
    expect(hiddenPath.length).toBeGreaterThan(0);

    const hiddenInCat = conditionIssues(
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.secretNote","operator":"exists"},"then":"x"}],"default":""}}}',
      { lens },
    );
    expect(hiddenInCat.length).toBeGreaterThan(0);

    const bindInValue = tokenIssues('{{value {"bind":"actor"}}}', { lens });
    expect(bindInValue.map((i) => i.message)).toContain('{{value}} does not support bindings');

    const bindInCond = tokenIssues(
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.name","operator":"equals","bind":"target"},"then":"x"}],"default":""}}}',
      { lens },
    );
    expect(bindInCond.map((i) => i.message)).toContain('{{categorize}} does not support bindings');

    const objectLiteral = tokenIssues('{{value {"value":{"a":1}}}}', { lens });
    expect(objectLiteral.map((i) => i.message)).toContain(
      '{{value}} cannot render an object literal',
    );

    const protoPath = tokenIssues('{{value {"path":"data.__proto__.polluted"}}}', { lens });
    expect(protoPath.map((i) => i.message).join(' ')).toContain('prototype key');
  });

  it('feeds embedded rules into collectRules, contentRuleReferences, and collectHydrationPaths', () => {
    const content =
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.tagAttachments","arrayOperator":"any","condition":{"field":"tag.id","operator":"equals","value":"tag-vip"}},"then":"VIP"}],"default":"Guest"}}}' +
      '{{value {"field":"recipient.orders","aggregate":{"mode":"sum","field":"amount"},"filter":{"field":"status","operator":"equals","value":"paid"}}}}';

    expect(collectRules(content, new Map(), lens)).toHaveLength(2);
    expect(contentRuleReferences(lens, content)).toEqual([{ model: 'Tag', id: 'tag-vip' }]);

    const { fieldPaths } = collectHydrationPaths(content);
    expect(fieldPaths).toContain('recipient.tagAttachments');
    expect(fieldPaths).toContain('recipient.tagAttachments.tag.id');
    expect(fieldPaths).toContain('recipient.orders');
    expect(fieldPaths).toContain('recipient.orders.amount');
    expect(fieldPaths).toContain('recipient.orders.status');
  });

  it('validates standalone (lensless) component bodies for shape, bindings, dates, and match: all', () => {
    expect(tokenIssues('{{value {"ahead":{"days":1}}}}')[0]?.message).toContain('{{datetime ...}}');
    expect(
      tokenIssues(
        '{{categorize {"match":"all","cases":[{"if":{"field":"recipient.name","operator":"exists"},"then":"x"}]}}}',
      )[0]?.message,
    ).toContain('add join=", "');
    expect(tokenIssues('{{value {"bind":"x"}}}')[0]?.message).toContain(
      'does not support bindings',
    );
  });

  it('supports loop bindings inside {{#each}} and rejects lens reads inside opaque loops', () => {
    const lensedLoop =
      '{{#each recipient.orders as=order index=idx}}' +
      '{{value {"if":{"field":"idx","operator":"equals","value":0},"then":{"path":"order.label"},"else":"More"}}}' +
      '{{/each}}';
    expect(tokenIssues(lensedLoop, { lens })).toEqual([]);
    expect(conditionIssues(lensedLoop, { lens })).toEqual([]);

    const opaqueLeak =
      '{{#each data.items as=item}}' +
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.name","operator":"exists"},"then":"x"}],"default":""}}}' +
      '{{/each}}';
    expect(conditionIssues(opaqueLeak, { lens })[0]?.message).toContain('loop over an opaque slot');

    const opaqueFilterOnlyAggregate =
      '{{#each data.items as=item}}' +
      '{{value {"field":"recipient.orders","aggregate":{"mode":"count"},"filter":{"field":"status","operator":"equals","value":"paid"}}}}' +
      '{{/each}}';
    expect(conditionIssues(opaqueFilterOnlyAggregate, { lens })[0]?.message).toContain(
      'loop over an opaque slot',
    );
  });
});

describe('expression tokens — rendering, aggregates, clamps, and escaping', () => {
  it('evaluates scalar values, offsets, conditionals, and aggregates with windows and clamps', () => {
    const template =
      'Total: {{value {"field":"recipient.orders","aggregate":{"mode":"sum","field":"amount"},"filter":{"field":"status","operator":"equals","value":"paid"}}}}, ' +
      'Top: {{value {"field":"recipient.orders","aggregate":{"mode":"pick","field":"label"},"filter":{"field":"status","operator":"equals","value":"paid"},"orderBy":[{"field":"amount","dir":"desc"}],"take":1}}}, ' +
      'Tags: {{value {"field":"recipient.tagAttachments","aggregate":{"mode":"distinct","field":"tag.name"}} join=" & "}}, ' +
      'Score+5: {{value {"path":"recipient.score","offset":{"value":5}}}}';

    const { output, issues } = renderWith(template, { recipient: baseRecipient });
    expect(issues).toEqual([]);
    expect(output).toBe(
      'Total: 350, Top: Pro &lt;Plan&gt;, Tags: VIP &amp; Beta &amp; Co, Score+5: 30',
    );
  });

  it('evaluates {{categorize}} under match: first and match: all (including empty list)', () => {
    const firstTemplate =
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.tagAttachments","arrayOperator":"any","condition":{"field":"tag.id","operator":"equals","value":"tag-vip"}},"then":"VIP"},{"if":{"field":"recipient.score","operator":"greaterThan","value":10},"then":"Active"}],"default":"Standard"}}}';
    const first = renderWith(
      firstTemplate,
      { recipient: baseRecipient },
      { existingTargets: new Set(['Tag|tag-vip']) },
    );
    expect(first.issues).toEqual([]);
    expect(first.output).toBe('VIP');

    const fallback = renderWith(
      firstTemplate,
      { recipient: { ...baseRecipient, score: 0, tagAttachments: [] } },
      { existingTargets: new Set(['Tag|tag-vip']) },
    );
    expect(fallback.issues).toEqual([]);
    expect(fallback.output).toBe('Standard');

    const allTemplate =
      '{{categorize {"match":"all","cases":[{"if":{"field":"recipient.score","operator":"greaterThan","value":20},"then":"High<Score>"},{"if":{"field":"recipient.name","operator":"exists"},"then":"Named"}]} join=" | "}}';
    const matchedAll = renderWith(allTemplate, { recipient: baseRecipient });
    expect(matchedAll.issues).toEqual([]);
    expect(matchedAll.output).toBe('High&lt;Score&gt; | Named');

    const emptyAll = renderWith(
      '{{categorize {"match":"all","cases":[{"if":{"field":"recipient.score","operator":"greaterThan","value":999},"then":"Whale"}]} join=", "}}',
      { recipient: baseRecipient },
    );
    expect(emptyAll.issues).toEqual([]);
    expect(emptyAll.output).toBe('');
  });

  it('degrades tokens whose embedded rule references a deleted target', () => {
    const template =
      '{{categorize {"match":"first","cases":[{"if":{"field":"recipient.tagAttachments","arrayOperator":"any","condition":{"field":"tag.id","operator":"equals","value":"tag-vip"}},"then":"VIP"}],"default":"Standard"}}}';

    const { output, issues } = renderWith(
      template,
      { recipient: baseRecipient },
      { existingTargets: new Set() },
    );
    expect(output).toBe('');
    expect(issues).toHaveLength(1);
    expect(issues[0]?.detail).toContain('tag-vip');
  });

  it('evaluates loop-bound expressions inside {{#each}}', () => {
    const template =
      '{{#each recipient.orders as=order index=idx filter={"field":"order.status","operator":"equals","value":"paid"}}}' +
      '[{{value {"if":{"field":"idx","operator":"equals","value":0},"then":"FIRST","else":"NEXT"}}}:{{value {"path":"order.label"}}}]' +
      '{{/each}}';

    const { output, issues } = renderWith(template, { recipient: baseRecipient });
    expect(issues).toEqual([]);
    expect(output).toBe('[FIRST:Starter][NEXT:Pro &lt;Plan&gt;]');
  });

  it('reports runtime Date and object values read through the opaque data slot', () => {
    const dateRun = renderWith('{{value {"path":"data.when"}}}', {
      recipient: baseRecipient,
      data: { when: new Date('2027-01-01T00:00:00Z') },
    });
    expect(dateRun.output).toBe('');
    expect(dateRun.issues[0]?.detail).toContain('{{datetime ...}}');

    const objRun = renderWith('{{value {"path":"data.nested"}}}', {
      recipient: baseRecipient,
      data: { nested: { a: 1 } },
    });
    expect(objRun.output).toBe('');
    expect(objRun.issues[0]?.detail).toContain('non-primitive');
  });
});
