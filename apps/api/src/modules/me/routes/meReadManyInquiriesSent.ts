/**
 * @atlas
 * @kind route
 * @partOf feature:users
 */
import { readRoute } from '#/lib/routeTemplates';
import { inquirySentListFilterLens } from '#/modules/inquiry/schemas/inquiryListFilterLenses';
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
  filterLens: inquirySentListFilterLens,
  responseSchema: inquiryResponseSchema,
});
