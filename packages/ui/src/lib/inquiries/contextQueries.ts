/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { inquiryQuery } from '@template/ui/lib/inquiries/inquiryQuery';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

type InquiryQueryParams = { query?: Record<string, unknown> };

const buildInquiryContextQuery = (
  direction: 'sentMany' | 'receivedMany',
  context: TenantContext,
  params?: InquiryQueryParams,
) => {
  const { module, path } = ownerOperationTarget(context);
  return inquiryQuery(
    apiQueryOptions(
      sdk[module].inquiry[direction],
      path ? { path, query: params?.query } : { query: params?.query },
    ),
  );
};

export const sentInquiryContextQueries = (context: TenantContext, params?: InquiryQueryParams) =>
  buildInquiryContextQuery('sentMany', context, params);

export const receivedInquiryContextQueries = (
  context: TenantContext,
  params?: InquiryQueryParams,
) => buildInquiryContextQuery('receivedMany', context, params);
