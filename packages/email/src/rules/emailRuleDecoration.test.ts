import { describe, expect, it } from 'bun:test';
import { type Condition, check } from '@inixiative/json-rules';
import {
  describeFacets,
  describeFieldPath,
  resolve,
  validateDecoration,
  viewRoot,
} from '@inixiative/rules-builder';
import { lensFor } from '@template/db/lens';
import { emailLensFor } from '@template/email/registry/emailLensFor';
import { emailTemplateRegistry } from '@template/email/registry/emailTemplateRegistry';
import type { EmailOwnerRef } from '@template/email/render/owner';
import {
  type EmailLensInput,
  emailLens,
  emailRuleViolations,
  emailSurface,
} from '@template/email/rules/emailLens';
import { emailRuleDecoration } from '@template/email/rules/emailRuleDecoration';
import { lensFields } from '@template/shared/rules';

const labelsFor = (input?: EmailLensInput) => {
  const source = emailSurface(emailLens(input));
  return describeFacets(viewRoot(resolve(source)), emailRuleDecoration(source)).map(
    ({ label }) => label,
  );
};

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
    const { facets } = emailRuleDecoration(source);
    expect(validateDecoration(resolve(source), { facets })).toEqual([]);
  });

  it('every step to a recipient or system field it shows, but an id, has a name written for people', () => {
    const source = emailSurface(emailLens());
    const view = resolve(source);
    const { labels } = emailRuleDecoration(source);
    const unnamed = lensFields(view.lens)
      .map(({ path }) => path)
      .filter((path) => path.split('.').at(-1) !== 'id')
      .filter(
        (path) =>
          !describeFieldPath(viewRoot(view), path, labels)?.spans.every(({ label }) => label),
      );
    expect(unnamed).toEqual([]);
  });

  it('calls the sender and the recipient by their place, not by the model behind them', () => {
    const source = emailSurface(emailLens({ sender: lensFor('User') }));
    const nameOf = (path: string) =>
      describeFieldPath(viewRoot(resolve(source)), path, emailRuleDecoration(source).labels)
        ?.labels;
    expect(nameOf('sender.email')).toEqual(['Sender', 'Email']);
    expect(nameOf('recipient.email')).toEqual(['Recipient', 'Email']);
  });

  it('every name it sends is a field of the default email lens', () => {
    const source = emailSurface(emailLens());
    expect(validateDecoration(resolve(source), emailRuleDecoration(source))).toEqual([]);
  });

  it.each(Object.keys(emailTemplateRegistry))('fits the lens of %s, whoever owns it', (slug) => {
    const owners: EmailOwnerRef[] = [
      { ownerModel: 'default' },
      { ownerModel: 'User', userId: 'user' },
      { ownerModel: 'Organization', organizationId: 'organization' },
      { ownerModel: 'Space', organizationId: 'organization', spaceId: 'space' },
    ];
    const violations = owners.flatMap((owner) => {
      const source = emailSurface(emailLensFor(slug, owner));
      return validateDecoration(resolve(source), emailRuleDecoration(source));
    });
    expect(violations).toEqual([]);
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
