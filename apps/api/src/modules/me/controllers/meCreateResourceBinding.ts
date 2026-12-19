/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { contextArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import { meCreateResourceBindingRoute } from '#/modules/me/routes/meCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const meCreateResourceBindingController = makeController(
  meCreateResourceBindingRoute,
  async (c, respond) => {
    const binding = await createResourceBinding(
      c.get('permix'),
      contextArtifactOwner(c),
      c.req.valid('json'),
    );
    return respond.created(binding);
  },
);
