/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { EmailTemplatesPage } from '@template/ui/pages/EmailTemplatesPage';

export const Route = createFileRoute('/_authenticated/communications/emailTemplates')({
  component: EmailTemplatesPage,
});
