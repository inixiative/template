/**
 * @atlas
 * @kind page
 * @partOf feature:integrations
 * @uses primitive:ui
 */
import { createFileRoute } from '@tanstack/react-router';
import { IntegrationFamilyPage } from '@template/ui/pages';

const IntegrationFamilyRoute = () => {
  const { id } = Route.useParams();
  return <IntegrationFamilyPage integrationFamilyId={id} />;
};

export const Route = createFileRoute('/_authenticated/settings/integrations/families/$id')({
  component: IntegrationFamilyRoute,
});
