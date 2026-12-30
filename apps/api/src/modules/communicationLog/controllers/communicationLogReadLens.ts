/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { bindLens } from '@inixiative/json-rules';
import { builderSource } from '@inixiative/rules-builder';
import { emptyPartyFkColumns, fetchSourceValues, polymorphicAxis } from '@template/db';
import { emailCascadeBindings } from '@template/email/render/owner';
import { makeError } from '#/lib/errors';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { makeController } from '#/lib/utils/makeController';
import { communicationLogReadLensRoute } from '#/modules/communicationLog/routes/communicationLogReadLens';
import {
  communicationLogListFilterLens,
  ownerCommunicationLogListFilterLens,
} from '#/modules/communicationLog/schemas/communicationLogListFilterLens';

export const communicationLogReadLensController = makeController(
  communicationLogReadLensRoute,
  async (c, respond) => {
    if (!c.get('user') && !c.get('token')) {
      throw makeError({ status: 401, message: 'Authentication required' });
    }
    const query = c.req.valid('query');
    const pseudoRecord = {
      ...emptyPartyFkColumns(polymorphicAxis('CommunicationLog', 'ownerModel')),
      ownerModel: query.ownerModel,
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.organizationId ? { organizationId: query.organizationId } : {}),
      ...(query.spaceId ? { spaceId: query.spaceId } : {}),
    };
    await validateRecordPermission(c.get('permix'), 'communicationLog', pseudoRecord, 'read');

    if (query.ownerModel === 'platform' || query.ownerModel === 'admin') {
      return respond.ok({
        source: builderSource(communicationLogListFilterLens),
        sourceValues: await fetchSourceValues(communicationLogListFilterLens),
        decoration: { facets: [] },
      });
    }

    const lens = bindLens(
      ownerCommunicationLogListFilterLens,
      emailCascadeBindings({
        ownerModel: query.ownerModel,
        userId: query.userId ?? null,
        organizationId: query.organizationId ?? null,
        spaceId: query.spaceId ?? null,
      }),
    );

    const [emailTemplateWhere, emailComponentWhere] = await Promise.all([
      fetchAdmittedRecordsWhere(c, 'emailTemplate', 'read'),
      fetchAdmittedRecordsWhere(c, 'emailComponent', 'read'),
    ]);

    return respond.ok({
      source: builderSource(lens),
      sourceValues: await fetchSourceValues(lens, {
        whereByModel: {
          EmailTemplate: emailTemplateWhere,
          EmailComponent: emailComponentWhere,
        },
      }),
      decoration: { facets: [] },
    });
  },
);
