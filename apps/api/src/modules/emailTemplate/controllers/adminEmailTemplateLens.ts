/**
 * @atlas
 * @kind controller
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { polymorphicSchema } from '@template/db';
import { isNil, omitBy, pick } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { adminEmailTemplateLensRoute } from '#/modules/emailTemplate/routes/adminEmailTemplateLens';
import { fetchEmailTemplateLens } from '#/modules/emailTemplate/services/fetchEmailTemplateLens';

const ownerSchema = polymorphicSchema('EmailTemplate', 'ownerModel');

export const adminEmailTemplateLensController = makeController(
  adminEmailTemplateLensRoute,
  async (c, respond) => {
    const query = c.req.valid('query');
    const ownerFields = omitBy(
      pick(query, ['ownerModel', 'organizationId', 'spaceId', 'userId']),
      isNil,
    );
    const parsedOwner = ownerSchema.safeParse(ownerFields);
    if (!parsedOwner.success) {
      throw makeError({
        status: 422,
        message: parsedOwner.error.issues.map((issue) => issue.message).join('; '),
      });
    }
    return respond.ok(
      await fetchEmailTemplateLens(query.slug, {
        ownerModel: query.ownerModel,
        organizationId: query.organizationId,
        spaceId: query.spaceId,
        userId: query.userId,
        locale: query.locale,
      }),
    );
  },
);
