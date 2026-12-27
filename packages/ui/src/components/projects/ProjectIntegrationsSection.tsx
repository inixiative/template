/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */

import { ConnectableIntegrationsCard } from '@template/ui/components/projects/ConnectableIntegrationsCard';
import { ConnectedProjectIntegrationsCard } from '@template/ui/components/projects/ConnectedProjectIntegrationsCard';
import type { RenderProjectIntegrationResources } from '@template/ui/components/projects/ProjectIntegrationDetails';
import type { ProjectRecord } from '@template/ui/lib/projectContextQueries';

export type ProjectIntegrationsSectionProps = {
  project: ProjectRecord;
  renderProjectIntegrationResources?: RenderProjectIntegrationResources;
};

export const ProjectIntegrationsSection = ({
  project,
  renderProjectIntegrationResources,
}: ProjectIntegrationsSectionProps) => (
  <div className="space-y-6" data-testid="project-integrations-section">
    <ConnectedProjectIntegrationsCard
      project={project}
      renderProjectIntegrationResources={renderProjectIntegrationResources}
    />
    <ConnectableIntegrationsCard project={project} />
  </div>
);
