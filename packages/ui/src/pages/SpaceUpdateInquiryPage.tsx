/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { spaceCreateInquiry } from '@template/sdk';
import type { UpdateSpaceContent } from '@template/shared/inquiry';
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

export const SpaceUpdateInquiryPage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const spaceId = context.space!.id;
  const organizationId = context.organization?.id ?? '';

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');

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

    createMutation.mutate(
      {
        inquiry: {
          type: 'updateSpace',
          sourceOrganizationId: organizationId,
          sourceSpaceId: spaceId,
          targetOrganizationId: '',
        },
        call: () =>
          apiMutation(spaceCreateInquiry<true>)({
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
      },
      {
        onSuccess: () => {
          setName('');
          setSlug('');
        },
      },
    );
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
                  <label className="text-sm font-medium" htmlFor="update-name">
                    New name
                  </label>
                  <input
                    id="update-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Leave blank to keep current"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="update-slug">
                    New slug
                  </label>
                  <input
                    id="update-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="Leave blank to keep current"
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </div>
                <Button
                  show={canRequestUpdate}
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || (!name.trim() && !slug.trim())}
                >
                  Submit request
                </Button>
              </CardContent>
            </Card>
          );
        }}
      </Skeleton>
    </Page>
  );
};
