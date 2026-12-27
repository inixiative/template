/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses none
 */
import { createFileRoute } from '@tanstack/react-router';
import { redirectPreservingContext } from '@template/ui/lib';

export const Route = createFileRoute('/_authenticated/communications/emails')({
  beforeLoad: (context) => {
    if (context.location.pathname === '/communications/emails') {
      redirectPreservingContext(context, '/communications/emails/templates');
    }
  },
});
