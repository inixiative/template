/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import type { UpdateSpaceContent } from '@template/shared/inquiry';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';

const UpdateSpaceSourceSummary = ({ inquiry }: { inquiry: InquiryItem }) => {
  const content = inquiry.content as UpdateSpaceContent | null | undefined;
  const changes = [
    content?.name && `name -> ${content.name}`,
    content?.slug && `slug -> ${content.slug}`,
  ]
    .filter(Boolean)
    .join(', ');
  return <span>{changes || 'Space update request'}</span>;
};

const UpdateSpaceTargetSummary = ({ inquiry }: { inquiry: InquiryItem }) => (
  <span>{inquiry.sourceSpace?.name ?? inquiry.sourceOrganization?.name ?? '—'}</span>
);

export const updateSpaceComponents: InquiryTypeComponents = {
  label: 'Space Update',
  source: { summary: UpdateSpaceSourceSummary },
  target: { summary: UpdateSpaceTargetSummary },
};
