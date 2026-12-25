/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { contextArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import { organizationCreateResourceBindingRoute } from '#/modules/organization/routes/organizationCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const organizationCreateResourceBindingController = makeController(
  organizationCreateResourceBindingRoute,
  async (c, respond) => {
    const binding = await createResourceBinding(
      c.get('permix'),
      contextArtifactOwner(c),
      c.req.valid('json'),
    );
    return respond.created(binding);
  },
);
