/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses feature:email
 */
import { describe, expect, it } from 'bun:test';
import { composeNarrowed } from '@inixiative/rules-builder';
import { defaultEmailLens, emailSurface } from '@template/email/rules/emailLens';
import { makeEmailFieldGuard } from '@template/ui/lib/email/makeEmailFieldGuard';

describe('makeEmailFieldGuard', () => {
  it('allows a presence check only on a field the lens can check', () => {
    const canGuard = makeEmailFieldGuard(composeNarrowed(emailSurface(defaultEmailLens)));

    expect(canGuard('recipient.name')).toBe(true);
    expect(canGuard('recipient.noSuchColumn')).toBe(false);
  });

  it('answers undefined before the lens has loaded', () => {
    expect(makeEmailFieldGuard(null)('recipient.name')).toBeUndefined();
  });
});
