/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses feature:project
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationCreateProjectRoute } from '#/modules/organization/routes/organizationCreateProject';

export const organizationCreateProjectController = makeController(
  organizationCreateProjectRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);
    const project = await db.project.create({
      data: { ...c.req.valid('json'), ownerModel: 'Organization', organizationId: organization.id },
    });
    return respond.created(project);
  },
);
