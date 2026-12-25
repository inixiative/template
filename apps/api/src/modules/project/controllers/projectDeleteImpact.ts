/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { makeController } from '#/lib/utils/makeController';
import { projectDeleteImpactRoute } from '#/modules/project/routes/projectDeleteImpact';

export const projectDeleteImpactController = makeController(
  projectDeleteImpactRoute,
  async (c, respond) => {
    const project = contextResource<'project'>(c);
    return respond.ok(await fetchDeleteImpact('Project', project));
  },
);
