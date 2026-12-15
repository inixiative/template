/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses feature:email
 */
import { describe, expect, it } from 'bun:test';
import { composeNarrowed } from '@inixiative/rules-builder';
import { defaultEmailLens, emailSurface } from '@template/email/rules/emailLens';
import { makeEmailDirectiveDescriber } from '@template/ui/lib/email/makeEmailDirectiveDescriber';
import { UNDESCRIBED_CONDITION } from '@template/ui/lib/email/undescribedCondition';

const describeEmailDirective = makeEmailDirectiveDescriber(
  composeNarrowed(emailSurface(defaultEmailLens)),
);
const describeWithoutLens = makeEmailDirectiveDescriber(null);
const ifBlock = (rule: unknown, body: string, otherwise?: string) =>
  `{{#if rule=${JSON.stringify(rule)}}}${body}${otherwise === undefined ? '' : `{{else}}${otherwise}`}{{/if}}`;

describe('makeEmailDirectiveDescriber', () => {
  it('reads a link part in plain words, labels from the lens', () => {
    const raw = ifBlock(
      { field: 'recipient.email', operator: 'notEmpty' },
      ' <a href="mailto:{{recipient.email}}">Write back</a>',
    );

    expect(describeEmailDirective(raw)).toEqual({
      content: '“Write back” link',
      condition: 'Only when the recipient has an email',
      isDescribed: true,
    });
  });

  it('describes a field condition on a recipient column', () => {
    const raw = ifBlock({ field: 'recipient.name', operator: 'isEmpty' }, 'Hi there');

    expect(describeEmailDirective(raw)).toMatchObject({
      content: 'Hi there',
      condition: 'Only when the recipient has no name',
    });
  });

  it('describes an equality on a recipient column', () => {
    const raw = ifBlock({ field: 'recipient.name', operator: 'equals', value: 'Ada' }, 'x');

    expect(describeEmailDirective(raw).condition).toBe('Only when the recipient’s name is Ada');
  });

  it('falls back honestly for rules it cannot say in words', () => {
    const compound = ifBlock(
      {
        all: [
          { field: 'recipient.name', operator: 'notEmpty' },
          { field: 'recipient.email', operator: 'notEmpty' },
        ],
      },
      'Hi {{recipient.name}}',
    );
    const unknownField = ifBlock({ field: 'recipient.noSuchColumn', operator: 'notEmpty' }, 'x');
    const withElse = ifBlock({ field: 'recipient.name', operator: 'notEmpty' }, 'A', 'B');

    expect(describeEmailDirective(compound)).toEqual({
      content: 'Hi Recipient name',
      condition: UNDESCRIBED_CONDITION,
      isDescribed: false,
    });
    expect(describeEmailDirective(unknownField).condition).toBe(UNDESCRIBED_CONDITION);
    expect(describeEmailDirective(withElse).condition).toBe(UNDESCRIBED_CONDITION);
    expect(
      describeWithoutLens(ifBlock({ field: 'recipient.name', operator: 'notEmpty' }, 'x'))
        .condition,
    ).toBe(UNDESCRIBED_CONDITION);
  });

  it('calls a loop a repeated list rather than guessing at its rule', () => {
    expect(describeEmailDirective('{{#each data.items as=item}}x{{/each}}').content).toBe(
      'A repeated list',
    );
  });

  it('shows link text and nested parts as readable words, not tokens or rule code', () => {
    const nested = ifBlock(
      { field: 'recipient.email', operator: 'notEmpty' },
      '<a href="mailto:{{recipient.email}}">{{recipient.name}}, write back</a>',
    );
    const withInner = ifBlock(
      { field: 'recipient.name', operator: 'notEmpty' },
      `Hi ${ifBlock({ field: 'recipient.email', operator: 'notEmpty' }, '{{recipient.email}}')} &amp; co`,
    );

    expect(describeEmailDirective(nested).content).toBe('“Recipient name, write back” link');
    expect(describeEmailDirective(withInner).content).toBe('Hi Recipient email & co');
  });
});
