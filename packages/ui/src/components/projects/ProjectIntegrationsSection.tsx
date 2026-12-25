/**
 * @atlas
 * @kind component
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import { ConnectedIntegrationsCard } from '@template/ui/components/projects/ConnectedIntegrationsCard';
import { ConnectIntegrationCard } from '@template/ui/components/projects/ConnectIntegrationCard';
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
      <ConnectedIntegrationsCard
        project={project}
        scopes={scopes}
        renderProjectIntegrationResources={renderProjectIntegrationResources}
      />
      <ConnectIntegrationCard project={project} scopes={scopes} />
    </div>
  );
};
