/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { contextArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import { organizationUserCreateResourceBindingRoute } from '#/modules/organizationUser/routes/organizationUserCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const organizationUserCreateResourceBindingController = makeController(
  organizationUserCreateResourceBindingRoute,
  async (c, respond) => {
    const binding = await createResourceBinding(
      c.get('permix'),
      contextArtifactOwner(c),
      c.req.valid('json'),
    );
    return respond.created(binding);
  },
);
