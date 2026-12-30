/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import { keepPreviousData } from '@tanstack/react-query';
import type { EmailTemplatePreview } from '@template/sdk';
import { SkeletonText } from '@template/ui/components/primitives/SkeletonText';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useDebounce } from '@template/ui/hooks/useDebounce';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import {
  type EmailTemplatePreviewBody,
  emailTemplateQueries,
} from '@template/ui/lib/email/emailTemplateQueries';
import { isAuthenticatedTenantContext } from '@template/ui/lib/tenantContext';
import { useAppStore } from '@template/ui/store';
import { useMemo } from 'react';

const PREVIEW_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

export const emailPreviewDocument = (html: string): string => {
  const content = document.implementation.createHTMLDocument().createElement('html');
  content.innerHTML = html;
  for (const node of content.querySelectorAll(
    'script,meta,link,base,iframe,object,embed,set,animate',
  )) {
    node.remove();
  }
  for (const node of content.querySelectorAll('a,area')) {
    node.removeAttribute('href');
    node.removeAttribute('xlink:href');
  }
  const meta = content.ownerDocument.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = PREVIEW_CSP;
  content.prepend(meta);
  return `<!doctype html>${content.outerHTML}`;
};

const EmailPreviewCard = ({ preview }: { preview?: EmailTemplatePreview }) => {
  const html = preview?.html;
  const srcDoc = useMemo(() => (html ? emailPreviewDocument(html) : undefined), [html]);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border bg-background shadow-sm">
        <div className="space-y-1 border-b px-4 py-3">
          {preview ? (
            <>
              <p className="break-words text-sm font-medium">{preview.subject || 'No subject'}</p>
              {preview.previewText && (
                <p className="break-words text-xs text-muted-foreground">{preview.previewText}</p>
              )}
            </>
          ) : (
            <>
              <SkeletonText width="14rem" />
              <SkeletonText width="9rem" />
            </>
          )}
        </div>
        {srcDoc ? (
          <iframe
            className="block h-[26rem] w-full bg-white"
            title="Email preview"
            sandbox=""
            referrerPolicy="no-referrer"
            srcDoc={srcDoc}
          />
        ) : (
          <div className="h-[26rem] w-full bg-muted/40" />
        )}
      </div>

      {preview && preview.findings.length > 0 && (
        <ul aria-label="Preflight findings" className="space-y-2 text-sm">
          {preview.findings.map((finding) => (
            <li
              key={`${finding.code}:${finding.location ?? finding.target ?? ''}:${finding.message}:${JSON.stringify(finding.ranges ?? [])}`}
              className="break-words"
            >
              <strong
                className={finding.severity === 'error' ? 'text-destructive' : 'text-foreground'}
              >
                {finding.severity === 'error' ? 'Error' : 'Warning'}
              </strong>{' '}
              {finding.location ?? finding.target} {finding.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export type EmailPreviewProps = {
  draft: EmailTemplatePreviewBody;
  ownerModel?: OwnerModel;
};

export const EmailPreview = ({ draft, ownerModel }: EmailPreviewProps) => {
  const context = useAppStore((state) => state.tenant.context);
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);

  const normalizedDraft = useMemo<EmailTemplatePreviewBody>(
    () => ({
      subject: draft.subject,
      mjml: draft.mjml,
      ...(draft.slug ? { slug: draft.slug } : {}),
      ...(draft.kind ? { kind: draft.kind } : {}),
      locale: draft.locale?.trim() || 'en',
    }),
    [draft.subject, draft.mjml, draft.slug, draft.kind, draft.locale],
  );
  const debouncedDraft = useDebounce(normalizedDraft, 300);

  const previewSlot = isAuthenticatedTenantContext(context, authUserId)
    ? emailTemplateQueries(context, { ownerModel }).preview(debouncedDraft)
    : null;

  let content: React.ReactNode = null;
  if (!normalizedDraft.mjml.trim() || !debouncedDraft.mjml.trim()) {
    content = <p className="text-sm text-muted-foreground">Write MJML to render a preview.</p>;
  } else if (previewSlot) {
    content = (
      <Skeleton
        query={{
          ...previewSlot,
          placeholderData: keepPreviousData,
          retry: false,
        }}
      >
        {(preview) => <EmailPreviewCard preview={preview} />}
      </Skeleton>
    );
  }

  return (
    <section className="min-w-0 space-y-4 bg-muted/30 p-5 sm:p-6" aria-label="Preview">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold tracking-tight">Preview</h3>
        <span className="text-xs text-muted-foreground">Sample preview</span>
      </div>
      {content}
    </section>
  );
};
