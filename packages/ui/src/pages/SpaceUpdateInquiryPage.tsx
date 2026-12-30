/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import type { UpdateSpaceContent } from '@template/shared/inquiry';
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

export const SpaceUpdateInquiryPage = () => {
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const spaceId = context.space?.id ?? '';
  const organizationId = context.organization?.id ?? '';

  const ownerKey = tenantContextToKey(context, auth.user?.id ?? null);
  const key = {
    ownerKey,
    id: EDITOR_DRAFT,
    party: 'source',
    discriminator: { type: 'updateSpace' },
  } as const;
  const baseline = useMemo(() => editorEmptyDraft('inquiry', 'updateSpace'), []);
  const editor = useEditor('inquiry', key, baseline);
  const draftContent = (editor.value.content ?? {}) as { name?: string; slug?: string };
  const name = draftContent.name ?? '';
  const slug = draftContent.slug ?? '';

  const updateContent = (patch: Partial<{ name: string; slug: string }>) => {
    editor.update({ content: { ...draftContent, ...patch } });
  };

  const sentQuery = sentInquiryContextQueries(context, {
    query: { searchFields: inquiryFiltersToSearchFields({ types: ['updateSpace'] }) },
  });
  const createMutation = useCreateInquiryMutation();

  const canRequestUpdate = useCanActOnInquiry(
    { type: 'updateSpace', sourceModel: 'Space', targetModel: 'admin' },
    'send',
    'source',
  );

  const handleSubmit = () => {
    const content: UpdateSpaceContent = {};
    if (name.trim()) content.name = name.trim();
    if (slug.trim()) content.slug = slug.trim();

    createMutation.mutate({
      inquiry: {
        type: 'updateSpace',
        sourceOrganizationId: organizationId,
        sourceSpaceId: spaceId,
        targetOrganizationId: '',
      },
      call: () =>
        apiMutation(sdk.space.inquiry.create)({
          path: { id: spaceId },
          body: {
            type: 'updateSpace',
            status: 'sent',
            content,
            targetModel: 'admin',
          },
        }),
      optimisticItem: {
        type: 'updateSpace',
        status: 'sent',
        content,
      },
      onSuccess: () => useAppStore.getState().editors.inquiry.remove(key),
    });
  };

  return (
    <Page
      title="Update space"
      description="Request a new name or slug for this space. Changes take effect once a platform admin approves them."
    >
      <Skeleton query={sentQuery}>
        {(sentInquiries) => {
          const activeInquiry = sentInquiries?.data.find(
            (inquiry) => !isInquiryClosedOrExpired(inquiry),
          );
          const activeContent = activeInquiry?.content as UpdateSpaceContent | null | undefined;
          return activeInquiry ? (
            <Card>
              <CardHeader>
                <CardTitle>Update request in progress</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <InquiryStatusBadge inquiry={activeInquiry} />
                </div>
                {activeContent?.name && (
                  <div>
                    <p className="text-sm text-muted-foreground">Proposed name</p>
                    <p className="text-sm font-medium">{activeContent.name}</p>
                  </div>
                )}
                {activeContent?.slug && (
                  <div>
                    <p className="text-sm text-muted-foreground">Proposed slug</p>
                    <p className="text-sm font-medium">{activeContent.slug}</p>
                  </div>
                )}
                <InquirySourceControls inquiry={activeInquiry} />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{sentInquiries ? 'New update request' : 'Update request'}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="update-name">New name</Label>
                  <Input
                    id="update-name"
                    type="text"
                    value={name}
                    onChange={(e) => updateContent({ name: e.target.value })}
                    placeholder="Leave blank to keep current"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="update-slug">New slug</Label>
                  <Input
                    id="update-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => updateContent({ slug: e.target.value })}
                    placeholder="Leave blank to keep current"
                  />
                </div>
                {canRequestUpdate ? (
                  <EditorControls
                    editor={editor}
                    showReset={false}
                    submitLabel="Submit request"
                    submittingLabel="Submitting…"
                    isPending={createMutation.isPending}
                    canSave={Boolean(name.trim() || slug.trim())}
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
