/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { mjmlPaletteAt } from '@template/ui/lib/email/mjmlPalette';

const selectionAt = (template: string) => {
  const offset = template.indexOf('|');
  expect(offset).toBeGreaterThanOrEqual(0);
  const value = template.slice(0, offset) + template.slice(offset + 1);
  return { from: offset, to: offset, value };
};

describe('mjmlPaletteAt', () => {
  it('filters MJML block elements by active parent tag', () => {
    expect(
      mjmlPaletteAt(selectionAt('<mj-body>|</mj-body>')).blockElements.map((el) => el.id),
    ).toEqual(['mj-section']);
    expect(
      mjmlPaletteAt(selectionAt('<mj-section>|</mj-section>')).blockElements.map((el) => el.id),
    ).toEqual(['mj-column']);
    expect(
      mjmlPaletteAt(selectionAt('<mj-column>|</mj-column>')).blockElements.map((el) => el.id),
    ).toEqual(['mj-text', 'mj-button', 'mj-image', 'mj-divider', 'mj-spacer', 'mj-social']);
  });

  it('offers HTML inline marks only inside inline text parents', () => {
    const insideText = mjmlPaletteAt(selectionAt('<mj-text>Hello |</mj-text>'));
    expect(insideText.inlineMarks.map((mark) => mark.id)).toEqual([
      'html-bold',
      'html-italic',
      'html-code',
      'html-link',
    ]);
    expect(insideText.blockElements).toEqual([]);

    expect(
      mjmlPaletteAt(selectionAt('<mj-button>Click |</mj-button>')).inlineMarks.map(
        (mark) => mark.id,
      ),
    ).toEqual(['html-bold', 'html-italic', 'html-code', 'html-link']);

    expect(mjmlPaletteAt(selectionAt('<mj-section>|</mj-section>')).inlineMarks).toEqual([]);
    expect(mjmlPaletteAt().inlineMarks).toEqual([]);
    expect(mjmlPaletteAt().blockElements.length).toBeGreaterThan(0);
  });
});
