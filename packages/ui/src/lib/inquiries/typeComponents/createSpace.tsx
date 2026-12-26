/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import type { SpaceContent } from '@template/shared/inquiry';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';

const CreateSpaceSourceSummary = ({ inquiry }: { inquiry: InquiryItem }) => {
  const content = inquiry.content as SpaceContent | null | undefined;
  return (
    <span>
      {content?.name ?? '—'}
      {content?.slug && <span className="text-muted-foreground ml-1">/{content.slug}</span>}
    </span>
  );
};

const CreateSpaceTargetSummary = ({ inquiry }: { inquiry: InquiryItem }) => (
  <span>{inquiry.sourceOrganization?.name ?? '—'}</span>
);

export const createSpaceComponents: InquiryTypeComponents = {
  label: 'Space Request',
  source: { summary: CreateSpaceSourceSummary },
  target: { summary: CreateSpaceTargetSummary },
};
