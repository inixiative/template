/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui, primitive:sdk
 */
import type { MePreviewEmailTemplateData } from '@template/sdk';
import { EmailPreview } from '@template/ui/components/email/EmailPreview';
import { emailPreviewDrawer } from '@template/ui/components/email/EmailPreviewDrawer.localization';
import { EmailSampleFields } from '@template/ui/components/email/EmailSampleFields';
import { Tabs, tabElementId } from '@template/ui/components/primitives/Tabs';
import { useEmailSamples } from '@template/ui/hooks/email/useEmailSamples';
import { useEmailTemplatePreview } from '@template/ui/hooks/email/useEmailTemplatePreview';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import type { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';

export type DrawerState = {
  tab: string;
  setTab: (tab: string) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
};

type Props = {
  id: string;
  samples: Parameters<typeof useEmailSamples>[0];
  surface: Parameters<typeof useEmailSamples>[2];
  draft: MePreviewEmailTemplateData['body'];
  render: ReturnType<typeof emailTemplateQueries>['preview'];
  drawer: DrawerState;
};

export const EmailPreviewDrawer = ({ id, samples, surface, draft, render, drawer }: Props) => {
  const copy = useLocalization(emailPreviewDrawer);
  const sample = useEmailSamples(samples, id, surface);
  const invalid = sample.errors.size > 0;
  const result = useEmailTemplatePreview(
    render,
    { ...draft, sampleData: sample.sampleData },
    invalid,
  );
  const preview = invalid ? (
    <p role="alert" className="p-5 text-sm text-destructive">
      {copy.invalid}
    </p>
  ) : (
    <EmailPreview result={result} custom={Boolean(sample.sampleData)} />
  );
  return (
    <div className="min-w-0">
      <Tabs
        tabs={[
          { id: 'preview', label: copy.preview },
          { id: 'sample', label: copy.sample },
        ]}
        className="sticky top-0 bg-background px-5 pt-4"
        activeTab={drawer.tab}
        onTabChange={drawer.setTab}
      />
      <div role="tabpanel" aria-labelledby={tabElementId(drawer.tab)}>
        {drawer.tab === 'sample' ? (
          <EmailSampleFields sample={sample} defaults={result.defaults} error={result.error} />
        ) : (
          preview
        )}
      </div>
    </div>
  );
};
