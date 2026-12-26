/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 */
import { readRoute } from '#/lib/routeTemplates';
import { inquiryReceivedListFilterLens } from '#/modules/inquiry/schemas/inquiryListFilterLenses';
import { inquiryResponseSchema } from '#/modules/inquiry/schemas/inquiryResponseSchemas';
import { Modules } from '#/modules/modules';

export const organizationReadManyInquiriesReceivedRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.inquiry,
  action: 'received',
  many: true,
  paginate: true,
  filterLens: inquiryReceivedListFilterLens,
  responseSchema: inquiryResponseSchema,
  permission: 'manage',
});
