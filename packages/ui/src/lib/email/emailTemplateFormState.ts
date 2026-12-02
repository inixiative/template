/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import { pick } from 'lodash-es';

export type EmailTemplateFormState = Pick<
  EmailTemplateListRow,
  'id' | 'name' | 'slug' | 'locale' | 'kind' | 'subject' | 'mjml'
>;

export const emailTemplateFormState = (template: EmailTemplateFormState): EmailTemplateFormState =>
  pick(template, ['id', 'name', 'slug', 'locale', 'kind', 'subject', 'mjml']);
