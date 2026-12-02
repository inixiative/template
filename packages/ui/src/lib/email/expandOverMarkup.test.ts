/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { expandOverMarkup } from '@template/ui/lib/email/expandOverMarkup';

describe('expandOverMarkup', () => {
  it('grows a start that fell inside a tag back to the tag', () => {
    const doc = '<mj-text>Hi</mj-text>';
    expect(expandOverMarkup(doc, 1, doc.length)).toEqual({ from: 0, to: doc.length });
  });

  it('grows an end that fell inside a tag past it', () => {
    const doc = '<mj-text>Hi</mj-text>';
    const insideClose = doc.indexOf('</mj-text>') + 3;

    expect(expandOverMarkup(doc, 0, insideClose)).toEqual({ from: 0, to: doc.length });
  });

  it('grows off a marker boundary too', () => {
    const doc = '{{recipient.firstName}}';

    expect(expandOverMarkup(doc, 5, 10)).toEqual({ from: 0, to: doc.length });
  });

  it('leaves a selection that already sits on boundaries alone', () => {
    const doc = '<mj-column><mj-text>Hi</mj-text></mj-column>';
    const from = doc.indexOf('<mj-text>');
    const to = doc.indexOf('</mj-column>');

    expect(expandOverMarkup(doc, from, to)).toEqual({ from, to });
  });

  it('leaves a text-only selection alone', () => {
    const doc = '<mj-text>Hello there</mj-text>';
    const from = doc.indexOf('Hello');
    const to = doc.indexOf(' there');

    expect(expandOverMarkup(doc, from, to)).toEqual({ from, to });
  });

  it('grows a selection edge out of a tag whose attribute contains >', () => {
    const doc = '<mj-text title="a > b">Hi</mj-text>';
    const afterQuotedGt = doc.indexOf('> b') + 1;

    expect(expandOverMarkup(doc, afterQuotedGt, doc.length)).toEqual({ from: 0, to: doc.length });
  });

  it('grows a start inside a rule payload back to the marker', () => {
    const doc = '{{#if rule={"value":"{{x}}"}}}body{{/if}}';

    expect(expandOverMarkup(doc, doc.indexOf('"}}}'), doc.length).from).toBe(0);
  });
});
