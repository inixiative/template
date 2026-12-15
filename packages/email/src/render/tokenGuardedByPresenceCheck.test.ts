import { describe, expect, it } from 'bun:test';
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

  it('refuses a token a rule cannot test and a fallback that is not plain text', () => {
    expect(() => tokenGuardedByPresenceCheck('item.name', 'x')).toThrow();
    expect(() => tokenGuardedByPresenceCheck('recipient', 'x')).toThrow();
    expect(() =>
      tokenGuardedByPresenceCheck('datetime data.mission.endsAt tz=UTC', 'soon'),
    ).toThrow();
    expect(() => tokenGuardedByPresenceCheck('recipient.firstName', ' there')).toThrow();
    expect(() => tokenGuardedByPresenceCheck('recipient.firstName', 'R&D')).toThrow();
  });
});
