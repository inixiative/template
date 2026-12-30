/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EditorControls,
  Input,
  Label,
  Page,
  Skeleton,
} from '@template/ui/components';
import { InquirySourceControls, InquiryStatusBadge } from '@template/ui/components/inquiries';
import { useCanActOnInquiry, useCreateInquiryMutation, useEditor } from '@template/ui/hooks';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { sentInquiryContextQueries } from '@template/ui/lib/inquiries/contextQueries';
import {
  inquiryFiltersToSearchFields,
  isInquiryClosedOrExpired,
} from '@template/ui/lib/inquiries/queryKeys';
import { tenantContextToKey } from '@template/ui/lib/tenantContext';
import { EDITOR_DRAFT, editorEmptyDraft, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useMemo } from 'react';

export const SpaceTransferInquiryPage = () => {
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const spaceId = context.space?.id ?? '';
  const organizationId = context.organization?.id ?? '';

  const ownerKey = tenantContextToKey(context, auth.user?.id ?? null);
  const key = {
    ownerKey,
    id: EDITOR_DRAFT,
    party: 'source',
    discriminator: { type: 'transferSpace' },
  } as const;
  const baseline = useMemo(() => editorEmptyDraft('inquiry', 'transferSpace'), []);
  const editor = useEditor('inquiry', key, baseline);
  const targetOrganizationSlug = editor.value.targetOrganizationSlug ?? '';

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
    createMutation.mutate({
      inquiry: {
        type: 'transferSpace',
        sourceOrganizationId: organizationId,
        sourceSpaceId: spaceId,
        targetOrganizationId: '',
      },
      call: () =>
        apiMutation(sdk.space.inquiry.create)({
          path: { id: spaceId },
          body: {
            type: 'transferSpace',
            status: 'sent',
            content: {},
            targetModel: 'Organization',
            targetOrganizationSlug,
          },
        }),
      optimisticItem: {
        type: 'transferSpace',
        status: 'sent',
        targetOrganization: null,
      },
      onSuccess: () => useAppStore.getState().editors.inquiry.remove(key),
    });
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
                  <Label htmlFor="target-org-slug">Target organization slug</Label>
                  <Input
                    id="target-org-slug"
                    type="text"
                    placeholder="organization-slug"
                    {...editor.textField('targetOrganizationSlug')}
                  />
                </div>
                {canRequestTransfer ? (
                  <EditorControls
                    editor={editor}
                    showReset={false}
                    submitLabel="Request transfer"
                    submittingLabel="Requesting…"
                    isPending={createMutation.isPending}
                    canSave={Boolean(targetOrganizationSlug.trim())}
                    onSubmit={handleSubmit}
                  />
                ) : null}
              </CardContent>
            </Card>
          );
        }}
      </Skeleton>
    </Page>
  );
};
