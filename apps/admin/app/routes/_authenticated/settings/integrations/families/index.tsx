/**
 * @atlas
 * @kind page
 * @partOf feature:integrations
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { IntegrationFamiliesPage } from '@template/ui/pages';

export const Route = createFileRoute('/_authenticated/settings/integrations/families/')({
  component: IntegrationFamiliesPage,
});
