import { describe, expect, it } from 'bun:test';
import { readTagAttribute } from '@template/email/render/readTagAttribute';
import { tagAttributes } from '@template/email/render/tagAttributes';
import { writeTagAttribute } from '@template/email/render/writeTagAttribute';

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
    expect(readTagAttribute(DISGUISED, 'href')).toBeUndefined();
  });

  it('writes, replaces and removes an attribute without touching another attribute’s value', () => {
    expect(writeTagAttribute(DISGUISED, 'href', 'https://good')).toBe(
      `<mj-button title="see href='https://evil'" href="https://good">`,
    );
    expect(writeTagAttribute('<mj-image src="a" alt="b" />', 'alt', 'c & d')).toBe(
      '<mj-image src="a" alt="c &amp; d" />',
    );
    expect(writeTagAttribute('<mj-image src="a" alt="b" />', 'src', null)).toBe(
      '<mj-image alt="b" />',
    );
  });
});
