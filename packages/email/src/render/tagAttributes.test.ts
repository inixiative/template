import { describe, expect, it } from 'bun:test';
import { openTagWithAttribute } from '@template/email/render/openTagWithAttribute';
import { tagAttributes } from '@template/email/render/tagAttributes';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

const DISGUISED = `<mj-button title="see href='https://evil'">`;

describe('tagAttributes', () => {
  it('reads each attribute once, never text inside another attribute’s value', () => {
    expect(
      tagAttributes(`<mj-image src="a.png" alt='x "y"' padding=4 hidden />`).map(
        ({ name, value }) => [name, value],
      ),
    ).toEqual([
      ['src', 'a.png'],
      ['alt', 'x "y"'],
      ['padding', '4'],
      ['hidden', undefined],
    ]);
    expect(tagAttributeValue(DISGUISED, 'href')).toBeUndefined();
  });

  it('writes, replaces and removes an attribute without touching another attribute’s value', () => {
    expect(openTagWithAttribute(DISGUISED, 'href', 'https://good')).toBe(
      `<mj-button title="see href='https://evil'" href="https://good">`,
    );
    expect(openTagWithAttribute('<mj-image src="a" alt="b" />', 'alt', 'c & d')).toBe(
      '<mj-image src="a" alt="c &amp; d" />',
    );
    expect(openTagWithAttribute('<mj-image src="a" alt="b" />', 'src', null)).toBe(
      '<mj-image alt="b" />',
    );
  });
});
