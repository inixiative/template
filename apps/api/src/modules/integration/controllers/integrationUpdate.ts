import type { Prisma } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { includeIntegrationResponse } from '#/modules/integration/queries/integrationIncludes';
import { integrationUpdateRoute } from '#/modules/integration/routes/integrationUpdate';
import { validateIntegrationConfiguration } from '#/modules/integration/validations/validateIntegrationConfiguration';
import { validateIntegrationRole } from '#/modules/integration/validations/validateIntegrationRole';

const permissionFields = ['role', 'full'];

export const integrationUpdateController = makeController(
  integrationUpdateRoute,
  async (c, respond) => {
    const db = c.get('db');
    const integration = contextResource<'integration'>(c);
    const body = c.req.valid('json');

    validateIntegrationConfiguration({
      provider: integration.provider,
      configuration: body.configuration,
    });
    if (permissionFields.some((field) => field in body)) {
      await validateIntegrationRole(c.get('permix'), integration);
      await validateIntegrationRole(c.get('permix'), { ...integration, ...body });
    }
    await db.integration.update({
      where: { id: integration.id },
      data: body as Prisma.IntegrationUncheckedUpdateInput,
    });
    const updated = await db.integration.findUniqueOrThrow({
      where: { id: integration.id },
      include: includeIntegrationResponse,
    });

    return respond.ok(updated);
  },
);
