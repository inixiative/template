import { describe, expect, it } from 'bun:test';
import { makeInheritedAttributeLookup } from '@template/email/render/makeInheritedAttributeLookup';
import { scanBodyTags } from '@template/email/render/scanBodyTags';
import { scanTags } from '@template/email/render/scanTags';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

describe('scanTags', () => {
  it('reads a "<" that does not start a tag name as text, not as a tag', () => {
    const source = '<mj-text>1 < 2 and 3 <4 or <-></mj-text>';

    expect(scanTags(source).map((tag) => [tag.name, tag.isClose])).toEqual([
      ['mj-text', false],
      ['mj-text', true],
    ]);
  });

  it('reports a tag left open at the end of the source with no end, and stops there', () => {
    const source = '<mj-section><mj-button href="https://x.y';

    expect(scanTags(source).map((tag) => [tag.name, tag.to])).toEqual([
      ['mj-section', '<mj-section>'.length],
      ['mj-button', -1],
    ]);
  });

  it('does not end a tag at a ">" inside a quoted attribute', () => {
    const source = '<mj-button href="https://x.y/?a>b">Go</mj-button>';
    const [open] = scanTags(source);
    const openTag = source.slice(open?.from, open?.to);

    expect(openTag).toBe('<mj-button href="https://x.y/?a>b">');
    expect(tagAttributeValue(openTag, 'href')).toBe('https://x.y/?a>b');
  });
});

describe('scanBodyTags', () => {
  it('skips an unfinished tag in the body instead of treating it as a button with no link', () => {
    const source = '<mjml><mj-body><mj-section><mj-column><mj-button';

    expect(scanBodyTags(source).find((tag) => tag.name === 'mj-button')?.to).toBe(-1);
  });

  it('leaves out tags inside mj-raw, mj-head and comments', () => {
    const source =
      '<mjml><mj-head><mj-title>t</mj-title></mj-head><mj-body><!-- <mj-button> --><mj-raw><mj-button></mj-raw><mj-text>x</mj-text></mj-body></mjml>';

    expect(scanBodyTags(source).map((tag) => tag.name)).toEqual(['mj-text', 'mj-text']);
  });
});

describe('makeInheritedAttributeLookup', () => {
  it('reads the tag, then its mj-class, then the tag default, then mj-all', () => {
    const source =
      '<mjml><mj-head><mj-attributes><mj-all href="all" /><mj-class name="cta" href="class" /><mj-button href="default" /></mj-attributes></mj-head></mjml>';
    const hrefOf = makeInheritedAttributeLookup(source, 'mj-button', 'href');

    expect(hrefOf('<mj-button href="own">')).toBe('own');
    expect(hrefOf('<mj-button mj-class="cta">')).toBe('class');
    expect(hrefOf('<mj-button>')).toBe('default');
    expect(makeInheritedAttributeLookup(source, 'mj-image', 'href')('<mj-image>')).toBe('all');
  });
});
