/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { emitAppEvent } from '#/appEvents/emit';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationUpdateRoute } from '#/modules/organization/routes/organizationUpdate';

export const organizationUpdateController = makeController(
  organizationUpdateRoute,
  async (c, respond) => {
    const org = contextResource<'organization'>(c);
    const body = c.req.valid('json');

    const organization = await db.organization.update({
      where: { id: org.id },
      data: body,
    });

    await emitAppEvent('organization.updated', { organization });

    return respond.ok(organization);
  },
);
