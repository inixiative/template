/**
 * @atlas
 * @kind controller
 * @partOf feature:inquiry
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { inquiryCancelRoute } from '#/modules/inquiry/routes/inquiryCancel';
import { cancelInquiry } from '#/modules/inquiry/services/cancelInquiry';

export const inquiryCancelController = makeController(inquiryCancelRoute, async (c, respond) => {
  const inquiry = contextResource<'inquiry'>(c);
  const { expectedUpdatedAt } = c.req.valid('query');

  await cancelInquiry(c, inquiry, expectedUpdatedAt);

  return respond.noContent();
});
