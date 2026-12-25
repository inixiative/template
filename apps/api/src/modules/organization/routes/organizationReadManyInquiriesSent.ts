/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 */
import { readRoute } from '#/lib/routeTemplates';
import { inquirySentListFilterLens } from '#/modules/inquiry/schemas/inquiryListFilterLenses';
import { inquiryResponseSchema } from '#/modules/inquiry/schemas/inquiryResponseSchemas';
import { Modules } from '#/modules/modules';

export const organizationReadManyInquiriesSentRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.inquiry,
  action: 'sent',
  many: true,
  paginate: true,
  filterLens: inquirySentListFilterLens,
  responseSchema: inquiryResponseSchema,
  permission: 'manage',
});
