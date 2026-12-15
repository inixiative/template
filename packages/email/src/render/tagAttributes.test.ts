import { describe, expect, it } from 'bun:test';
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
});
