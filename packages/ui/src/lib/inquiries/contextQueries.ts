/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
  meReceivedManyInquiries,
  meReceivedManyInquiriesQueryKey,
  meSentManyInquiries,
  meSentManyInquiriesQueryKey,
  organizationReceivedManyInquiries,
  organizationReceivedManyInquiriesQueryKey,
  organizationSentManyInquiries,
  organizationSentManyInquiriesQueryKey,
  spaceReceivedManyInquiries,
  spaceReceivedManyInquiriesQueryKey,
  spaceSentManyInquiries,
  spaceSentManyInquiriesQueryKey,
} from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { inquiryQuery } from '@template/ui/lib/inquiries/inquiryQuery';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';

type InquiryQueryParams = { query?: Record<string, unknown> };

export const sentInquiryContextQueries = makeContextQueries<InquiryQueryParams>()({
  user: (_args, params) =>
    inquiryQuery({
      queryKey: meSentManyInquiriesQueryKey({ query: params?.query }),
      queryFn: apiQuery(meSentManyInquiries<true>),
    }),
  organization: ({ organization }, params) =>
    inquiryQuery({
      queryKey: organizationSentManyInquiriesQueryKey({
        path: { id: organization.id },
        query: params?.query,
      }),
      queryFn: apiQuery(organizationSentManyInquiries<true>),
    }),
  space: ({ space }, params) =>
    inquiryQuery({
      queryKey: spaceSentManyInquiriesQueryKey({ path: { id: space.id }, query: params?.query }),
      queryFn: apiQuery(spaceSentManyInquiries<true>),
    }),
});

export const receivedInquiryContextQueries = makeContextQueries<InquiryQueryParams>()({
  user: (_args, params) =>
    inquiryQuery({
      queryKey: meReceivedManyInquiriesQueryKey({ query: params?.query }),
      queryFn: apiQuery(meReceivedManyInquiries<true>),
    }),
  organization: ({ organization }, params) =>
    inquiryQuery({
      queryKey: organizationReceivedManyInquiriesQueryKey({
        path: { id: organization.id },
        query: params?.query,
      }),
      queryFn: apiQuery(organizationReceivedManyInquiries<true>),
    }),
  space: ({ space }, params) =>
    inquiryQuery({
      queryKey: spaceReceivedManyInquiriesQueryKey({
        path: { id: space.id },
        query: params?.query,
      }),
      queryFn: apiQuery(spaceReceivedManyInquiries<true>),
    }),
});
