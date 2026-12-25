import { describe, expect, it } from 'bun:test';
import { type Condition, check } from '@inixiative/json-rules';
import { resolve, validateDecoration } from '@inixiative/rules-builder';
import { lensFor } from '@template/db/lens';
import {
  type EmailLensInput,
  emailLens,
  emailRuleViolations,
  emailSurface,
} from '@template/email/rules/emailLens';
import { emailRuleDecoration } from '@template/email/rules/emailRuleDecoration';

const labelsFor = (input?: EmailLensInput) =>
  emailRuleDecoration(emailSurface(emailLens(input))).facets.map((facet) => facet.label);

const PRESETS = [
  'Recipient has tag',
  'Recipient does not have tag',
  'Recipient is in segment',
  'Recipient is not in segment',
];

describe('emailRuleDecoration', () => {
  it('offers the recipient presets, then one branch per slot present', () => {
    expect(labelsFor()).toEqual([...PRESETS, 'Recipient', 'Data', 'System']);
    expect(labelsFor({ sender: lensFor('Organization') })).toEqual([
      ...PRESETS,
      'Sender',
      'Recipient',
      'Data',
      'System',
    ]);
  });

  it('leaves out what the template’s own lens hides', () => {
    const emailOnly = { narrowing: { recipient: { picks: ['email'] } } };
    expect(labelsFor(emailOnly)).toEqual(['Recipient', 'Data', 'System']);
    expect(
      labelsFor({
        narrowing: {
          recipient: {
            picks: ['email'],
            relations: { tagAttachments: { picks: [], relations: { tag: { picks: ['id'] } } } },
          },
        },
      }),
    ).toEqual([...PRESETS.slice(0, 2), 'Recipient', 'Data', 'System']);

    const source = emailSurface(emailLens(emailOnly));
    expect(validateDecoration(resolve(source), emailRuleDecoration(source))).toEqual([]);
  });

  it('a filled preset is a rule the lens admits, and it means what its name says', () => {
    const lens = emailLens();
    const recipientOf = (tagId: string, segmentId: string) => ({
      recipient: {
        tagAttachments: [{ tag: { id: tagId } }],
        customerRelationshipsAsCustomer: [{ segmentMembers: [{ segment: { id: segmentId } }] }],
      },
    });
    const matches = emailRuleDecoration(emailSurface(lens)).facets.flatMap(({ condition }) => {
      if (!condition) return [];
      const rule: Condition = JSON.parse(
        JSON.stringify(condition).replace('"variable":{}', '"value":"chosen"'),
      );
      expect(emailRuleViolations(lens, rule)).toEqual([]);
      return [
        [
          check(rule, recipientOf('chosen', 'chosen')) === true,
          check(rule, recipientOf('other', 'other')) === true,
        ],
      ];
    });
    expect(matches).toEqual([
      [true, false],
      [false, true],
      [true, false],
      [false, true],
    ]);
  });
});
