/**
 * @atlas
 * @kind route
 * @partOf feature:users
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { inquiryPartyRelations, inquiryPicks } from '#/modules/inquiry/schemas/inquiryPicks';
import { inquiryResponseSchema } from '#/modules/inquiry/schemas/inquiryResponseSchemas';
import { Modules } from '#/modules/modules';

export const meReadManyInquiriesSentRoute = readRoute({
  model: Modules.me,
  permission: 'read',
  submodel: Modules.inquiry,
  action: 'sent',
  many: true,
  skipId: true,
  paginate: true,
  filterLens: {
    parent: lensFor('Inquiry'),
    root: { picks: inquiryPicks, relations: inquiryPartyRelations },
  },
  responseSchema: inquiryResponseSchema,
});
