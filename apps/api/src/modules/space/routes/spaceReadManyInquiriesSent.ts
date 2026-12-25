/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { inquiryPartyRelations, inquiryPicks } from '#/modules/inquiry/schemas/inquiryPicks';
import { inquiryResponseSchema } from '#/modules/inquiry/schemas/inquiryResponseSchemas';
import { Modules } from '#/modules/modules';

export const spaceReadManyInquiriesSentRoute = readRoute({
  model: Modules.space,
  submodel: Modules.inquiry,
  action: 'sent',
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('Inquiry'),
    root: { picks: inquiryPicks, relations: inquiryPartyRelations },
  },
  responseSchema: inquiryResponseSchema,
  permission: 'manage',
});
