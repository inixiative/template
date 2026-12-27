/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { EmailComponentsPage } from '@template/ui/pages';

export const Route = createFileRoute('/_authenticated/communications/emails/components')({
  component: () => <EmailComponentsPage />,
});
