/**
 * @atlas
 * @kind route
 * @partOf feature:users
 */
import { readRoute } from '#/lib/routeTemplates';
import { inquiryReceivedListFilterLens } from '#/modules/inquiry/schemas/inquiryListFilterLenses';
import { inquiryResponseSchema } from '#/modules/inquiry/schemas/inquiryResponseSchemas';
import { Modules } from '#/modules/modules';

export const meReadManyInquiriesReceivedRoute = readRoute({
  model: Modules.me,
  permission: 'read',
  submodel: Modules.inquiry,
  action: 'received',
  many: true,
  skipId: true,
  paginate: true,
  filterLens: inquiryReceivedListFilterLens,
  responseSchema: inquiryResponseSchema,
});
