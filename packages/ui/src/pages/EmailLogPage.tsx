/**
 * @atlas
 * @kind page
 * @partOf primitive:ui, feature:email
 * @uses primitive:sdk
 */
import { CommunicationLogTable, Page } from '@template/ui/components';
import { adminCommunicationLogQueries } from '@template/ui/lib/email/communicationLogQueries';

export const EmailLogPage = () => (
  <Page
    title="Email log"
    description="Every outbound communication across the platform, newest first, with its status and any error."
  >
    <CommunicationLogTable queries={adminCommunicationLogQueries} />
  </Page>
);
