/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import { emailPreviewDrawer } from '@template/ui/components/email/EmailPreviewDrawer.localization';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import type { useEmailTemplatePreview } from '@template/ui/hooks/email/useEmailTemplatePreview';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { emailPreviewDocument } from '@template/ui/lib/email/emailPreviewDocument';

import { useMemo } from 'react';

type Props = {
  result: ReturnType<typeof useEmailTemplatePreview>;
  custom?: boolean;
};

export const EmailPreview = ({ result, custom }: Props) => {
  const copy = useLocalization(emailTemplateEditor);
  const drawer = useLocalization(emailPreviewDrawer);
  const { preview, pending, empty, error } = result;
  const html = preview?.html;
  const status = custom ? drawer.custom : copy.sample;
  const loading = preview ? copy.updating : copy.rendering;
  const srcDoc = useMemo(() => (html ? emailPreviewDocument(html) : undefined), [html]);
  return (
    <section className="min-w-0 space-y-4 bg-muted/30 p-5 sm:p-6" aria-label={copy.preview}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">{copy.preview}</h2>
        <span role="status" className="text-sm text-muted-foreground">
          {pending ? loading : status}
        </span>
      </div>
      {empty && <p className="text-sm text-muted-foreground">{copy.empty}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {preview && (
        <div
          className="overflow-hidden rounded-lg border bg-background shadow-sm"
          aria-busy={pending}
        >
          <div className="space-y-1 border-b px-4 py-3">
            <p className="break-words font-medium">{preview.subject || copy.noSubject}</p>
            {preview.previewText && (
              <p className="break-words text-sm text-muted-foreground">{preview.previewText}</p>
            )}
          </div>
          {srcDoc && (
            <iframe
              className="block h-[26rem] w-full bg-white"
              title={copy.preview}
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={srcDoc}
            />
          )}
        </div>
      )}
      {!pending && preview && preview.findings.length > 0 && (
        <ul aria-label={copy.findings} className="space-y-2 text-sm">
          {preview.findings.map((finding) => (
            <li key={JSON.stringify(finding)} className="break-words">
              <strong
                className={finding.severity === 'error' ? 'text-destructive' : 'text-foreground'}
              >
                {finding.severity === 'error' ? copy.error : copy.warning}
              </strong>{' '}
              {finding.location ?? finding.target} {finding.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
