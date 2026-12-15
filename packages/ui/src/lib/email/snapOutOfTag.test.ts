/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { snapOutOfTag } from '@template/ui/lib/email/snapOutOfTag';

describe('snapOutOfTag', () => {
  it('moves a caret parked inside a tag past its close', () => {
    const doc = '<mj-divider />';

    expect(snapOutOfTag(doc, 12)).toBe(doc.length);
  });

  it('moves out of an attribute the author clicked into', () => {
    const doc = '<mj-text color="red">Hi</mj-text>';

    expect(snapOutOfTag(doc, doc.indexOf('red'))).toBe(doc.indexOf('>') + 1);
  });

  it('leaves a caret in text alone', () => {
    const doc = '<mj-text>Hi</mj-text>';

    expect(snapOutOfTag(doc, doc.indexOf('Hi'))).toBe(doc.indexOf('Hi'));
  });

  it('leaves a caret between two tags alone', () => {
    expect(snapOutOfTag('<a></a>', 3)).toBe(3);
  });

  it('answers on an unterminated tag rather than hanging', () => {
    expect(snapOutOfTag('<mj-divi', 8)).toBe(8);
  });

  it('handles offset 0', () => {
    expect(snapOutOfTag('<a>', 0)).toBe(0);
  });

  it('treats a caret after a quoted > as still inside the tag', () => {
    const doc = '<mj-text title="a > b">Hi</mj-text>';

    expect(snapOutOfTag(doc, doc.indexOf('b"'))).toBe(doc.indexOf('>Hi') + 1);
  });
});
