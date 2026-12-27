/**
 * @atlas
 * @kind page
 * @partOf superadmin, feature:email
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { EmailLogPage } from '@template/ui/pages';

export const Route = createFileRoute('/_authenticated/communications/emailLog')({
  component: EmailLogPage,
});
