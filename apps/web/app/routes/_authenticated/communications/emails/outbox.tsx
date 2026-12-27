/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { ComingSoon, Page } from '@template/ui/components';

// Future outbox implementation tracked in tickets/COMM-020-email-outbox-and-member-scoping.md:
// add owner-scoped CommunicationLog read routes, split tenant vs. member outboxes with
// TenantOwnerTabs in non-personal contexts, and switch /communications/emails index default here.
export const Route = createFileRoute('/_authenticated/communications/emails/outbox')({
  component: () => (
    <Page title="Email outbox">
      <ComingSoon
        title="Email outbox"
        description="Sent emails and delivery status for this workspace will appear here."
        icon="lucide:mail"
      />
    </Page>
  ),
});
