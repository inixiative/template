/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { newEmailBlockSource } from '@template/ui/lib/email/newEmailBlockSource';

export type MjmlBlock = {
  label: string;
  tag: string;
  snippet: string;
  caretOffset?: number;
  needsImage?: boolean;
};

const COLUMN = `<mj-column>
  <mj-text>Text</mj-text>
</mj-column>`;

const SECTION = `<mj-section>
  <mj-column>
    <mj-text>Text</mj-text>
  </mj-column>
</mj-section>`;

export const MJML_BLOCKS: readonly MjmlBlock[] = [
  { label: 'Section', tag: 'mj-section', snippet: SECTION, caretOffset: SECTION.indexOf('Text') },
  { label: 'Column', tag: 'mj-column', snippet: COLUMN, caretOffset: COLUMN.indexOf('Text') },
  {
    label: 'Text',
    tag: 'mj-text',
    snippet: '<mj-text></mj-text>',
    caretOffset: '<mj-text>'.length,
  },
  {
    label: 'Button',
    tag: 'mj-button',
    snippet: '<mj-button href="#">Click</mj-button>',
    caretOffset: '<mj-button href="'.length,
  },
  {
    label: 'Image',
    tag: 'mj-image',
    snippet: '<mj-image src="" />',
    caretOffset: '<mj-image src="'.length,
    needsImage: true,
  },
  { label: 'Divider', tag: 'mj-divider', snippet: '<mj-divider />' },
  { label: 'Spacer', tag: 'mj-spacer', snippet: newEmailBlockSource('spacer') },
  {
    label: 'Social',
    tag: 'mj-social',
    snippet: '<mj-social>\n  <mj-social-element name="linkedin" />\n</mj-social>',
  },
];
