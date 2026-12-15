/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { snapOutOfMarkup } from '@template/ui/lib/email/snapOutOfMarkup';

describe('snapOutOfMarkup', () => {
  it('guards a marker and a tag with one call', () => {
    const token = '{{recipient.firstName}}';
    expect(snapOutOfMarkup(token, 5)).toBe(token.length);

    const tag = '<mj-divider />';
    expect(snapOutOfMarkup(tag, 12)).toBe(tag.length);
  });

  it('leaves a caret that is in neither alone', () => {
    const doc = '<mj-text>Hi {{recipient.firstName}} there</mj-text>';
    const between = doc.indexOf(' there');

    expect(snapOutOfMarkup(doc, between)).toBe(between);
  });
});
