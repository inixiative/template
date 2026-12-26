/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui, primitive:sdk
 */
import { useQueryClient } from '@tanstack/react-query';
import {
  type EmailTemplateReadResponse,
  emailTemplateUpdate,
  type MeReadManyEmailTemplatesResponse,
} from '@template/sdk';
import { EmailPreview } from '@template/ui/components/email/EmailPreview';
import {
  type DrawerState,
  EmailPreviewDrawer,
} from '@template/ui/components/email/EmailPreviewDrawer';
import { emailPreviewDrawer } from '@template/ui/components/email/EmailPreviewDrawer.localization';
import { EmailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import { DetailPanel } from '@template/ui/components/layout/DetailPanel';
import { ResponsiveDrawer } from '@template/ui/components/layout/ResponsiveDrawer';
import { Button } from '@template/ui/components/primitives/Button';
import type { draftsForOwner } from '@template/ui/hooks/email/EmailDraftsProvider';
import type { EmailTemplateEditorProps } from '@template/ui/hooks/email/useEmailTemplateEditor';
import { useEmailTemplateLens } from '@template/ui/hooks/email/useEmailTemplateLens';
import { useEmailTemplatePreview } from '@template/ui/hooks/email/useEmailTemplatePreview';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { useMediaQuery } from '@template/ui/hooks/useMediaQuery';
import { apiMutation } from '@template/ui/lib/apiMutation';
import type { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type Props = {
  context: TenantContext;
  samples: ReturnType<typeof draftsForOwner>['samples'];
  drawer: DrawerState;
  template: EmailTemplateReadResponse['data'];
  queries: ReturnType<typeof emailTemplateQueries>;
  drafts: EmailTemplateEditorProps['drafts'];
};

const EditableTemplate = ({ context, template, queries, drafts, samples, drawer }: Props) => {
  const copy = useLocalization(emailTemplateEditor);
  const { surface, failed, refreshing } = useEmailTemplateLens(context, template);
  const cache = useQueryClient();
  const labels = useLocalization(emailPreviewDrawer);
  const compact = useMediaQuery('(max-width: 1023px)');
  const [modal, setModal] = useState(false);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const docked = !compact && !drawer.collapsed;
  const { slug, locale, kind } = template;
  if (!surface && !refreshing)
    return (
      <p role="status" className="p-6 text-sm">
        {failed ? copy.unavailable : copy.loading}
      </p>
    );

  const save: EmailTemplateEditorProps['save'] = async (id, body) => {
    const pending = drafts.store.getState().get(id)?.pending;
    const { data } = await apiMutation(emailTemplateUpdate<true>)({ path: { id }, body });
    if (drafts.store.getState().get(id)?.pending !== pending) return data;
    const filter = { queryKey: queries.list.queryKey };
    await cache.cancelQueries(filter);
    if (drafts.store.getState().get(id)?.pending !== pending) return data;
    cache.setQueriesData<MeReadManyEmailTemplatesResponse>(
      filter,
      (page) =>
        page && {
          ...page,
          data: page.data.map((row) => (row.id === id ? data : row)),
        },
    );
    void cache.invalidateQueries(filter);
    return data;
  };

  return (
    <DetailPanel
      header={
        <div className="flex items-center justify-end gap-3 px-4 py-2">
          <Button
            type="button"
            ref={toggle}
            variant="ghost"
            size="sm"
            aria-expanded={compact ? modal : docked}
            onClick={() => (compact ? setModal(true) : drawer.setCollapsed(docked))}
          >
            {docked ? labels.collapse : labels.open}
          </Button>
        </div>
      }
      split={docked && <div ref={setTarget} />}
    >
      <EmailTemplateEditor
        template={template}
        drafts={drafts}
        save={save}
        source={surface?.source}
        decoration={surface?.decoration}
        preview={(value) => {
          const panel = surface ? (
            <EmailPreviewDrawer
              id={template.id}
              samples={samples}
              surface={surface}
              render={queries.preview}
              draft={{ slug, locale, kind, ...value }}
              drawer={drawer}
            />
          ) : (
            <p role="status" className="p-6 text-sm">
              {copy.loading}
            </p>
          );
          if (compact)
            return (
              <ResponsiveDrawer
                title={template.name}
                isOpen={modal}
                onClose={() => setModal(false)}
                finalFocus={toggle}
              >
                {panel}
              </ResponsiveDrawer>
            );
          return docked && target ? createPortal(panel, target) : null;
        }}
      />
      {template.componentSlugs.length > 0 && (
        <p className="px-6 py-3 text-sm text-muted-foreground">
          {copy.shared} {template.componentSlugs.join(', ')}
        </p>
      )}
    </DetailPanel>
  );
};

export const EmailWorkspace = ({ editable, ...props }: Props & { editable: boolean }) => {
  return editable ? <EditableTemplate {...props} /> : <ReadOnlyTemplate {...props} />;
};

const ReadOnlyTemplate = ({ template, queries }: Props) => {
  const copy = useLocalization(emailTemplateEditor);
  const { slug, locale, kind, subject, mjml } = template;
  const result = useEmailTemplatePreview(queries.preview, { slug, locale, kind, subject, mjml });
  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="px-6 pt-5 text-sm text-muted-foreground">
        {template.name} · {copy.readOnly}
      </p>
      <EmailPreview result={result} />
    </div>
  );
};
