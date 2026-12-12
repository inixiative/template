/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { NewEmailBlockKind } from '@template/ui/lib/email/emailBlockTypes';

export const NEW_EMAIL_BLOCK_LABELS: Record<NewEmailBlockKind, string> = {
  heading: 'Heading',
  text: 'Text',
  button: 'Button',
  image: 'Image',
  spacer: 'Spacer',
  divider: 'Divider',
};
