/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { indentedCaretOffset } from '@template/ui/lib/email/indentedCaretOffset';
import { indentSnippet } from '@template/ui/lib/email/indentSnippet';

describe('indentSnippet', () => {
  it('shifts every line but the first, which starts at the caret', () => {
    expect(indentSnippet('<mj-section>\n  <mj-column />\n</mj-section>', '      ')).toBe(
      '<mj-section>\n        <mj-column />\n      </mj-section>',
    );
  });

  it('leaves a single-line snippet untouched', () => {
    expect(indentSnippet('<mj-divider />', '    ')).toBe('<mj-divider />');
  });
});

describe('indentedCaretOffset', () => {
  it('moves the caret past the indentation inserted ahead of it', () => {
    const snippet =
      '<mj-section>\n  <mj-column>\n    <mj-text>Text</mj-text>\n  </mj-column>\n</mj-section>';
    const indent = '    ';

    expect(indentedCaretOffset(snippet, snippet.indexOf('Text'), indent)).toBe(
      indentSnippet(snippet, indent).indexOf('Text'),
    );
  });

  it('leaves a caret on the first line alone', () => {
    expect(indentedCaretOffset('<mj-button href="#">Go</mj-button>', 17, '      ')).toBe(17);
  });

  it('is a no-op at column zero, which is why the drift went unnoticed', () => {
    const snippet = '<a>\n<b>X</b>\n</a>';

    expect(indentedCaretOffset(snippet, snippet.indexOf('X'), '')).toBe(snippet.indexOf('X'));
  });
});
