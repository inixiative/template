import { describe, expect, it } from 'bun:test';
import { canGuardToken } from '@template/email/render/canGuardToken';
import { isGuardFallbackText } from '@template/email/render/isGuardFallbackText';
import { readTokenGuardedByPresenceCheck } from '@template/email/render/readTokenGuardedByPresenceCheck';
import { tokenGuardedByPresenceCheck } from '@template/email/render/tokenGuardedByPresenceCheck';

const GUARDED =
  '{{#if rule={"all":[{"field":"recipient.firstName","operator":"exists"},{"field":"recipient.firstName","operator":"notEmpty"}]}}}{{recipient.firstName}}{{else}}there{{/if}}';

describe('tokenGuardedByPresenceCheck', () => {
  it('writes the token inside an exists-and-notEmpty guard with the fallback in the else branch', () => {
    expect(tokenGuardedByPresenceCheck('recipient.firstName', 'there')).toBe(GUARDED);
  });

  it('writes an empty fallback when none is given', () => {
    expect(tokenGuardedByPresenceCheck('data.code')).toEndWith('{{data.code}}{{else}}{{/if}}');
  });

  it('reads back exactly what it writes', () => {
    const written = tokenGuardedByPresenceCheck('data.mission.name', 'your mission');
    expect(readTokenGuardedByPresenceCheck(`Hi ${written}!`, 3)).toEqual({
      path: 'data.mission.name',
      fallback: 'your mission',
      end: 3 + written.length,
    });
  });

  it('refuses a token a rule cannot test and a fallback that is not plain text', () => {
    expect(() => tokenGuardedByPresenceCheck('item.name', 'x')).toThrow();
    expect(() =>
      tokenGuardedByPresenceCheck('datetime data.mission.endsAt tz=UTC', 'soon'),
    ).toThrow();
    expect(() => tokenGuardedByPresenceCheck('recipient.firstName', ' there')).toThrow();
    expect(() => tokenGuardedByPresenceCheck('recipient.firstName', 'R&D')).toThrow();
  });
});

describe('canGuardToken', () => {
  it('accepts a path under a scope root and nothing else', () => {
    expect(canGuardToken('recipient.firstName')).toBe(true);
    expect(canGuardToken('sender.name')).toBe(true);
    expect(canGuardToken('data.request.opportunityName')).toBe(true);
    expect(canGuardToken('system.unsubscribeUrl')).toBe(true);
    expect(canGuardToken('datetime data.mission.endsAt tz=UTC')).toBe(false);
    expect(canGuardToken('item.name')).toBe(false);
    expect(canGuardToken('recipient')).toBe(false);
  });
});

describe('isGuardFallbackText', () => {
  it('accepts plain, non-blank text', () => {
    expect(isGuardFallbackText('there')).toBe(true);
    expect(isGuardFallbackText("everyone's team")).toBe(true);
    for (const text of ['', '  ', ' there', '{{x}}', '<b>you</b>', 'R&D', 'a } b'])
      expect(isGuardFallbackText(text)).toBe(false);
  });
});

describe('readTokenGuardedByPresenceCheck', () => {
  it('reads nothing that the writer would not write', () => {
    const entity = GUARDED.replace('there', 'friends &amp; family');
    const loopBinding = GUARDED.replaceAll('recipient.firstName', 'item.name');
    const otherBody = GUARDED.replace(
      '{{recipient.firstName}}{{else}}',
      'Hi {{recipient.firstName}}{{else}}',
    );
    const existsOnly = GUARDED.replace(
      ',{"field":"recipient.firstName","operator":"notEmpty"}',
      '',
    );
    const reordered = GUARDED.replace(
      '{"field":"recipient.firstName","operator":"exists"},{"field":"recipient.firstName","operator":"notEmpty"}',
      '{"field":"recipient.firstName","operator":"notEmpty"},{"field":"recipient.firstName","operator":"exists"}',
    );
    for (const source of [entity, loopBinding, otherBody, existsOnly, reordered])
      expect(readTokenGuardedByPresenceCheck(source, 0)).toBeNull();
  });
});
