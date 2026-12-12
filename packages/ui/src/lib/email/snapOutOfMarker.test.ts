/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { snapOutOfMarker } from '@template/ui/lib/email/snapOutOfMarker';

describe('snapOutOfMarker', () => {
  it('moves a caret parked inside a token past its close', () => {
    const doc = '{{recipient.firstName}}';

    expect(snapOutOfMarker(doc, '{{recipient.fi'.length)).toBe(doc.length);
  });

  it('does not stop at the `}}` inside a rule payload', () => {
    const doc = '{{#if rule={"all":[{"x":{"y":1}}]}}}body{{/if}}';
    const inside = '{{#if rule={"all'.length;

    expect(snapOutOfMarker(doc, inside)).toBe(doc.indexOf('body'));
  });

  it('leaves a caret between two markers alone', () => {
    expect(snapOutOfMarker('{{a.b}}{{c.d}}', 7)).toBe(7);
  });

  it('leaves an unterminated marker alone, since the author is still typing it', () => {
    expect(snapOutOfMarker('{{recipient.fi', 14)).toBe(14);
  });

  it('leaves plain text alone', () => {
    const doc = '<mj-text>Hello there</mj-text>';

    expect(snapOutOfMarker(doc, doc.indexOf('there'))).toBe(doc.indexOf('there'));
  });

  it('finds the enclosing rule marker past a literal {{…}} in its payload', () => {
    const doc = '{{#if rule={"value":"{{x}}"}}}body{{/if}}';

    expect(snapOutOfMarker(doc, doc.indexOf('"}}}'))).toBe(doc.indexOf('body'));
  });

  it('terminates on a marker that opens at offset zero', () => {
    const doc = '{{recipient.firstName}}';

    expect(snapOutOfMarker(doc, 5)).toBe(doc.length);
    expect(snapOutOfMarker(doc, 0)).toBe(0);
  });
});
