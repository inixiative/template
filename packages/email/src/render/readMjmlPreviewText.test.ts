import { describe, expect, it } from 'bun:test';
import { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';
import { readMjmlPreviewText } from '@template/email/render/readMjmlPreviewText';

describe('readMjmlPreviewText', () => {
  it('reads only the live preview in the head, decoded, the way MJML reads it', () => {
    const mjml =
      '<mjml><!-- <mj-head><mj-preview>Old</mj-preview></mj-head> --><mj-head><mj-preview>We&#39;re glad you&rsquo;re here&zwnj;&nbsp;</mj-preview></mj-head><mj-body><mj-raw><mj-preview>raw</mj-preview></mj-raw></mj-body></mjml>';

    expect(readMjmlPreviewText(mjml)).toBe("We're glad you’re here\u200c\u00a0");
  });

  it('leaves out a comment inside the preview, as the delivered inbox line does', () => {
    expect(
      readMjmlPreviewText(
        '<mjml><mj-head><mj-preview>Hello <!-- internal note -->there</mj-preview></mj-head></mjml>',
      ),
    ).toBe('Hello there');
  });

  it('is empty without a head preview', () => {
    expect(readMjmlPreviewText('<mjml><mj-body></mj-body></mjml>')).toBe('');
  });

  it('decodes every named and numeric entity, and leaves an out-of-range one as text', () => {
    expect(decodeHtmlEntities('&quot;a&quot; &#35; &#x23; &copy; &eacute; &bogus;')).toBe(
      '"a" # # © é &bogus;',
    );
    expect(decodeHtmlEntities('&#x110000;')).toBe('�');
  });
});
