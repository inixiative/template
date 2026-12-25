/**
 * @atlas
 * @kind controller
 * @partOf feature:customer
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { customerRelationshipReadRoute } from '#/modules/customerRelationship/routes/customerRelationshipRead';

export const customerRelationshipReadController = makeController(
  customerRelationshipReadRoute,
  async (c, respond) => {
    const customerRelationship = contextResource<'customerRelationship'>(c);
    return respond.ok(customerRelationship);
  },
);
