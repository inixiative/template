/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { EmailTemplatesPage } from '@template/ui/pages';

export const Route = createFileRoute('/_authenticated/communications/emails/templates')({
  component: () => <EmailTemplatesPage />,
});
