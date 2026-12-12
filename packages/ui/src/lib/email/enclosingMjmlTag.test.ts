/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { enclosingMjmlTag } from '@template/ui/lib/email/enclosingMjmlTag';

const tagAt = (doc: string, marker: string) => enclosingMjmlTag(doc, doc.indexOf(marker));

describe('enclosingMjmlTag (what the insert gates ask about the caret)', () => {
  it('names the innermost open element', () => {
    const doc =
      '<mjml><mj-body><mj-section><mj-column>HERE</mj-column></mj-section></mj-body></mjml>';

    expect(tagAt(doc, 'HERE')).toBe('mj-column');
  });

  it('is back outside once the element closed', () => {
    expect(tagAt('<mj-body><mj-section></mj-section>HERE</mj-body>', 'HERE')).toBe('mj-body');
  });

  it('reports nothing above the root', () => {
    expect(enclosingMjmlTag('HERE<mjml></mjml>', 0)).toBeNull();
  });

  it('does not let a void element swallow the rest of the document', () => {
    const doc = '<mj-column><mj-text>Line one<br>HERE</mj-text></mj-column>';

    expect(tagAt(doc, 'HERE')).toBe('mj-text');
  });

  it('reads a self-closing tag as closed, spelled either way', () => {
    const doc = '<mj-column><mj-divider /><mj-image src="a.png">HERE</mj-column>';

    expect(tagAt(doc, 'HERE')).toBe('mj-column');
  });

  it('is not fooled by a `>` inside a quoted attribute', () => {
    const doc = '<mj-column><mj-image alt="width > 100" />HERE</mj-column>';

    expect(tagAt(doc, 'HERE')).toBe('mj-column');
  });

  it('ignores a half-typed tag rather than reporting the fragment', () => {
    const doc = '<mj-column><mj-te';

    expect(enclosingMjmlTag(doc, doc.length)).toBe('mj-column');
  });

  it('pops only the element a stray close names', () => {
    const doc = '<mj-body><mj-section></mj-column>HERE</mj-section></mj-body>';

    expect(tagAt(doc, 'HERE')).toBe('mj-section');
  });
});
