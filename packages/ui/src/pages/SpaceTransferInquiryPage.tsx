/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { spaceCreateInquiry } from '@template/sdk';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Page,
  Skeleton,
} from '@template/ui/components';
import { InquirySourceControls, InquiryStatusBadge } from '@template/ui/components/inquiries';
import { useCanActOnInquiry, useCreateInquiryMutation } from '@template/ui/hooks';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { sentInquiryContextQueries } from '@template/ui/lib/inquiries/contextQueries';
import {
  inquiryFiltersToSearchFields,
  isInquiryClosedOrExpired,
} from '@template/ui/lib/inquiries/queryKeys';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useState } from 'react';

export const SpaceTransferInquiryPage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const spaceId = context.space!.id;
  const organizationId = context.organization?.id ?? '';

  const [targetOrgSlug, setTargetOrgSlug] = useState('');

  const sentQuery = sentInquiryContextQueries(context, {
    query: { searchFields: inquiryFiltersToSearchFields({ types: ['transferSpace'] }) },
  });
  const createMutation = useCreateInquiryMutation();

  const canRequestTransfer = useCanActOnInquiry(
    { type: 'transferSpace', sourceModel: 'Space', targetModel: 'Organization' },
    'send',
    'source',
  );

  const handleSubmit = () => {
    createMutation.mutate(
      {
        inquiry: {
          type: 'transferSpace',
          sourceOrganizationId: organizationId,
          sourceSpaceId: spaceId,
          targetOrganizationId: '',
        },
        call: () =>
          apiMutation(spaceCreateInquiry<true>)({
            path: { id: spaceId },
            body: {
              type: 'transferSpace',
              status: 'sent',
              content: {},
              targetModel: 'Organization',
              targetOrganizationSlug: targetOrgSlug.trim(),
            },
          }),
        optimisticItem: {
          type: 'transferSpace',
          status: 'sent',
          targetOrganization: null,
        },
      },
      {
        onSuccess: () => {
          setTargetOrgSlug('');
        },
      },
    );
  };

  return (
    <Page
      title="Transfer space"
      description="Request to transfer this space to another organization. The target organization must approve the transfer."
    >
      <Skeleton query={sentQuery}>
        {(sentInquiries) => {
          const activeInquiry = sentInquiries?.data.find(
            (inquiry) => !isInquiryClosedOrExpired(inquiry),
          );
          return activeInquiry ? (
            <Card>
              <CardHeader>
                <CardTitle>Transfer in progress</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <InquiryStatusBadge inquiry={activeInquiry} />
                </div>
                {activeInquiry.targetOrganization && (
                  <div>
                    <p className="text-sm text-muted-foreground">Target organization</p>
                    <p className="text-sm font-medium">{activeInquiry.targetOrganization.name}</p>
                  </div>
                )}
                <InquirySourceControls inquiry={activeInquiry} />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{sentInquiries ? 'New transfer request' : 'Transfer request'}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="target-org-slug">
                    Target organization slug
                  </label>
                  <input
                    id="target-org-slug"
                    type="text"
                    value={targetOrgSlug}
                    onChange={(e) => setTargetOrgSlug(e.target.value)}
                    placeholder="organization-slug"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </div>
                <Button
                  show={canRequestTransfer}
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || !targetOrgSlug.trim()}
                >
                  Request transfer
                </Button>
              </CardContent>
            </Card>
          );
        }}
      </Skeleton>
    </Page>
  );
};
