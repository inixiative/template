/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { flagHiddenAnchorFields } from '@template/ui/lib/rules/flagHiddenAnchorFields';

const source = {
  mapName: 'db',
  model: 'EmailRuleContext',
  maps: {
    db: {
      models: {
        EmailRuleContext: {
          fields: { recipient: { kind: 'object', type: 'Member', isList: false } },
        },
        Member: {
          fields: {
            firstName: { kind: 'scalar', type: 'String' },
            organizationId: { kind: 'scalar', type: 'String' },
          },
        },
      },
    },
  },
} as unknown as RuleBuilderSource;
const decoration = {
  facets: [],
  labels: {
    fields: {
      'Member.firstName': { label: 'First name' },
      'Member.organizationId': { hidden: true },
    },
  },
} as unknown as Decoration;
const options = [
  { value: 'recipient.firstName', label: 'First name' },
  { value: 'recipient.organizationId', label: 'organizationId' },
];

describe('flagHiddenAnchorFields', () => {
  test('flags a dotted option whose owning field decor is hidden, leaving labels alone', () => {
    const flagged = flagHiddenAnchorFields(options, decoration, source, new Set());
    expect(flagged.map((option) => option.hidden)).toEqual([undefined, true]);
    expect(flagged.map((option) => option.label)).toEqual(['First name', 'organizationId']);
  });

  test('never flags a facet', () => {
    const flagged = flagHiddenAnchorFields(
      options,
      decoration,
      source,
      new Set(['recipient.organizationId']),
    );
    expect(flagged.map((option) => option.hidden)).toEqual([undefined, undefined]);
  });

  test('hides a root relation the decoration declares hidden', () => {
    const signupSource = {
      mapName: 'db',
      model: 'SignupRuleContext',
      maps: {
        db: {
          models: {
            SignupRuleContext: {
              fields: {
                email: { kind: 'scalar', type: 'String' },
                attributes: { kind: 'object', type: 'SignupAttribute', isList: true },
              },
            },
          },
        },
      },
    } as unknown as RuleBuilderSource;
    const signupDecoration = {
      facets: [],
      labels: { fields: { 'SignupRuleContext.attributes': { label: 'Attributes', hidden: true } } },
    } as unknown as Decoration;
    const anchor = [
      { value: 'email', label: 'Email' },
      { value: 'attributes', label: 'Attributes' },
    ];
    const flagged = flagHiddenAnchorFields(
      anchor,
      signupDecoration,
      signupSource,
      new Set(['attributes.value']),
    );
    expect(flagged.map((option) => option.hidden)).toEqual([undefined, true]);
  });
});
