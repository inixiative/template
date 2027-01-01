/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { locateComponentsAt } from '@template/email/render/locate/locateComponentsAt';
import { locateEachBlocksAt } from '@template/email/render/locate/locateEachBlocksAt';
import { locateEmailBlocksAt } from '@template/email/render/locate/locateEmailBlocksAt';
import { locateIfBlockAt } from '@template/email/render/locate/locateIfBlockAt';
import { locateMjmlParentAt } from '@template/email/render/locate/locateMjmlParentAt';
import { locateSlotsAt } from '@template/email/render/locate/locateSlotsAt';

const atCaret = (template: string) => {
  const offset = template.indexOf('|');
  expect(offset).toBeGreaterThanOrEqual(0);
  const content = template.slice(0, offset) + template.slice(offset + 1);
  return { content, offset, location: locateEmailBlocksAt(content, offset) };
};

describe('locateEmailBlocksAt', () => {
  it('returns empty results for top-level text and clamps out-of-range offsets', () => {
    const content = 'Hello {{recipient.name}}';
    expect(locateEmailBlocksAt(content, 0)).toEqual({
      eachBlocks: [],
      ifBlock: undefined,
      components: [],
      slots: [],
      mjmlParent: null,
    });
    expect(locateEmailBlocksAt(content, -10)).toEqual(locateEmailBlocksAt(content, 0));
    expect(locateEmailBlocksAt(content, 999)).toEqual(locateEmailBlocksAt(content, content.length));
  });

  it('resolves outer-to-inner nested each blocks and index bindings, ignoring outside offsets', () => {
    const { location } = atCaret(
      '{{#each recipient.customerRelationshipsAsCustomer as=rel index=i}}{{#each rel.segmentMembers as=member}}|{{/each}}{{/each}}',
    );
    expect(location.eachBlocks).toEqual([
      {
        path: 'recipient.customerRelationshipsAsCustomer',
        at: 'recipient.customerRelationshipsAsCustomer',
        as: 'rel',
        index: 'i',
      },
      {
        path: 'rel.segmentMembers',
        at: 'recipient.customerRelationshipsAsCustomer.segmentMembers',
        as: 'member',
        index: undefined,
      },
    ]);

    expect(
      atCaret('{{#each recipient.organizationUsers as=membership}}x{{/each}}|').location.eachBlocks,
    ).toEqual([]);
    expect(
      atCaret('{{#each recipient.|organizationUsers as=membership}}x{{/each}}').location.eachBlocks,
    ).toEqual([]);
  });

  it('recovers enclosing each bindings on unterminated drafts and ignores malformed blocks', () => {
    const { location } = atCaret(
      '{{#each recipient.organizationUsers as=membership}}\n  {{#each membership.tags as=tag}}\n    Hello |',
    );
    expect(location.eachBlocks).toEqual([
      {
        path: 'recipient.organizationUsers',
        at: 'recipient.organizationUsers',
        as: 'membership',
        index: undefined,
      },
      {
        path: 'membership.tags',
        at: 'recipient.organizationUsers.tags',
        as: 'tag',
        index: undefined,
      },
    ]);

    expect(atCaret('{{#each recipient.|').location.eachBlocks).toEqual([]);
    expect(atCaret('{{#each a as=x}} {{/if}} {{/each}} AFTER|').location.eachBlocks).toEqual([]);
  });

  it('reports branch index, count, kind, hasElse, and ruleRange for closed and nested if blocks', () => {
    const ruleA = '{"field":"recipient.name","operator":"equals","value":"Ann"}';
    const ruleB = '{"field":"recipient.name","operator":"equals","value":"Bob"}';

    const firstBranch = atCaret(
      `{{#if rule=${ruleA}}}A|{{else if rule=${ruleB}}}B{{else}}C{{/if}}`,
    );
    expect(firstBranch.location.ifBlock).toMatchObject({
      branchIndex: 0,
      branchCount: 3,
      branchKind: 'if',
      hasElse: true,
      rule: JSON.parse(ruleA),
    });
    expect(
      firstBranch.content.slice(
        firstBranch.location.ifBlock?.ruleRange?.from,
        firstBranch.location.ifBlock?.ruleRange?.to,
      ),
    ).toBe(ruleA);

    const elseIfBranch = atCaret(`{{#if rule=${ruleA}}}A{{else if rule=${ruleB}}}B|{{/if}}`);
    expect(elseIfBranch.location.ifBlock).toMatchObject({
      branchIndex: 1,
      branchCount: 2,
      branchKind: 'elseIf',
      hasElse: false,
      rule: JSON.parse(ruleB),
    });
    expect(
      elseIfBranch.content.slice(
        elseIfBranch.location.ifBlock?.ruleRange?.from,
        elseIfBranch.location.ifBlock?.ruleRange?.to,
      ),
    ).toBe(ruleB);

    const elseBranch = atCaret(`{{#if rule=${ruleA}}}A{{else}}C|{{/if}}`);
    expect(elseBranch.location.ifBlock).toMatchObject({
      branchIndex: 1,
      branchCount: 2,
      branchKind: 'else',
      hasElse: true,
      rule: undefined,
      ruleRange: undefined,
    });

    const nested = atCaret(`{{#if rule=${ruleA}}}{{#if rule=${ruleB}}}|{{/if}}{{else}}C{{/if}}`);
    expect(nested.location.ifBlock).toMatchObject({
      branchIndex: 0,
      branchCount: 1,
      branchKind: 'if',
      hasElse: false,
      rule: JSON.parse(ruleB),
    });
  });

  it('recovers unterminated if blocks while typing and combines with unterminated each blocks', () => {
    const rule = '{"field":"membership.role","operator":"equals","value":"admin"}';
    const { content, location } = atCaret(
      `{{#each recipient.organizationUsers as=membership}}{{#if rule=${rule}}}\n  |`,
    );
    expect(location.eachBlocks).toHaveLength(1);
    expect(location.eachBlocks[0]?.as).toBe('membership');
    expect(location.ifBlock).toMatchObject({
      to: undefined,
      branchIndex: 0,
      branchCount: 1,
      branchKind: 'if',
      hasElse: false,
      rule: JSON.parse(rule),
    });
    expect(content.slice(location.ifBlock?.ruleRange?.from, location.ifBlock?.ruleRange?.to)).toBe(
      rule,
    );
  });

  it('tracks components and slots separately while still popping unclosed slots when their component closes', () => {
    const insideRef = atCaret('{{#component:card}}|{{/component:card}}');
    expect(insideRef.location.components).toEqual([{ slug: 'card', from: 0, to: 19 }]);
    expect(insideRef.location.slots).toEqual([]);

    const insideDefault = atCaret(
      '{{#component:card}}{{#slot:body:default}}|{{/slot:body:default}}{{/component:card}}',
    );
    expect(insideDefault.location.components).toEqual([{ slug: 'card', from: 0, to: 19 }]);
    expect(insideDefault.location.slots).toEqual([
      { name: 'body', isDefault: true, from: 19, to: 41 },
    ]);

    const insideOverride = atCaret(
      '{{#component:card}}{{#slot:body}}|{{/slot:body}}{{/component:card}}',
    );
    expect(insideOverride.location.components).toEqual([{ slug: 'card', from: 0, to: 19 }]);
    expect(insideOverride.location.slots).toEqual([
      { name: 'body', isDefault: false, from: 19, to: 33 },
    ]);

    expect(
      atCaret('{{#component:card}}{{#slot:body}}x{{/component:card}}|').location.slots,
    ).toEqual([]);

    expect(atCaret('{{/slot:stray}}{{#component:hero}}|').location.components).toEqual([
      { slug: 'hero', from: 15, to: 34 },
    ]);

    const midTag = atCaret('{{#comp|onent:card}}{{/component:card}}');
    expect(midTag.location.components).toEqual([]);
    expect(midTag.location.slots).toEqual([]);
  });

  it('tracks innermost non-void MJML parent including mj-raw while ignoring inline HTML, case, void tags, and comments', () => {
    expect(
      atCaret(
        '<mj-section><mj-column><mj-divider /><mj-text>Hi |</mj-text></mj-column></mj-section>',
      ).location.mjmlParent,
    ).toBe('mj-text');

    expect(atCaret('<mj-text>Hello <strong>|world</strong></mj-text>').location.mjmlParent).toBe(
      'mj-text',
    );

    expect(atCaret('<MJ-SECTION><MJ-COLUMN>Hi</mj-column>|</MJ-SECTION>').location.mjmlParent).toBe(
      'mj-section',
    );

    expect(
      atCaret('<mj-section><mj-column><mj-divider />|</mj-column></mj-section>').location
        .mjmlParent,
    ).toBe('mj-column');

    expect(
      atCaret('<mj-carousel><mj-carousel-image src="a.png">|</mj-carousel>').location.mjmlParent,
    ).toBe('mj-carousel');

    expect(atCaret('<mj-raw><table><tr><td>|</td></tr></table></mj-raw>').location.mjmlParent).toBe(
      'mj-raw',
    );

    expect(
      atCaret('<!-- <mj-section><mj-column> --><mj-body>|</mj-body>').location.mjmlParent,
    ).toBe('mj-body');

    expect(atCaret('<mj-column><mj-te|xt>Hi</mj-text></mj-column>').location.mjmlParent).toBe(
      'mj-column',
    );
  });

  it('omits ruleRange when trailing tokens follow the JSON object inside a rule marker', () => {
    const malformed = atCaret(
      '{{#if rule={"field":"recipient.name","operator":"exists"} extra}}body|{{/if}}',
    );
    expect(malformed.location.ifBlock).toMatchObject({
      branchIndex: 0,
      branchCount: 1,
      branchKind: 'if',
      hasElse: false,
      rule: undefined,
      ruleRange: undefined,
    });
  });

  it('exposes each, if, component, slot, and MJML locators independently', () => {
    const rule = '{"field":"item.active","operator":"equals","value":true}';
    const content = `<mj-section><mj-column>{{#component:card}}{{#slot:body}}{{#each items as=item}}{{#if rule=${rule}}}Hi{{/if}}{{/each}}{{/slot:body}}{{/component:card}}</mj-column></mj-section>`;
    const offset = content.indexOf('Hi');

    expect(locateEachBlocksAt(content, offset)).toHaveLength(1);
    expect(locateIfBlockAt(content, offset)?.branchKind).toBe('if');
    expect(locateComponentsAt(content, offset)).toEqual([{ slug: 'card', from: 23, to: 42 }]);
    expect(locateSlotsAt(content, offset)).toEqual([
      { name: 'body', isDefault: false, from: 42, to: 56 },
    ]);
    expect(locateMjmlParentAt(content, offset)).toBe('mj-column');
  });
});
