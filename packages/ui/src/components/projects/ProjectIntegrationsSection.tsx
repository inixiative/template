/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */

import { ConnectableIntegrationsCard } from '@template/ui/components/projects/ConnectableIntegrationsCard';
import { ConnectedProjectIntegrationsCard } from '@template/ui/components/projects/ConnectedProjectIntegrationsCard';
import type { RenderProjectIntegrationResources } from '@template/ui/components/projects/ProjectIntegrationDetails';
import {
  connectableIntegrationScopesForProject,
  type ProjectRecord,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';
import { useMemo } from 'react';

export type ProjectIntegrationsSectionProps = {
  project: ProjectRecord;
  renderProjectIntegrationResources?: RenderProjectIntegrationResources;
};

export const ProjectIntegrationsSection = ({
  project,
  renderProjectIntegrationResources,
}: ProjectIntegrationsSectionProps) => {
  const auth = useAppStore((state) => state.auth);
  const scopes = useMemo(
    () => connectableIntegrationScopesForProject(project, auth),
    [project, auth],
  );

  return (
    <div className="space-y-6" data-testid="project-integrations-section">
      <ConnectedProjectIntegrationsCard
        project={project}
        scopes={scopes}
        renderProjectIntegrationResources={renderProjectIntegrationResources}
      />
      <ConnectableIntegrationsCard project={project} scopes={scopes} />
    </div>
  );
};
