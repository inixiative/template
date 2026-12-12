/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { NewEmailBlockKind } from '@template/ui/lib/email/emailBlockTypes';

const NEW_EMAIL_BLOCK_SOURCES: Record<NewEmailBlockKind, string> = {
  heading: '<mj-text><h2 style="margin:0">New heading</h2></mj-text>',
  text: '<mj-text>New text</mj-text>',
  button: '<mj-button href="">Button</mj-button>',
  image: '<mj-image src="" alt="" />',
  spacer: '<mj-spacer height="20px" />',
  divider: '<mj-divider border-width="1px" border-color="#e0e0e0" />',
};

export const newEmailBlockSource = (kind: NewEmailBlockKind): string =>
  NEW_EMAIL_BLOCK_SOURCES[kind];
