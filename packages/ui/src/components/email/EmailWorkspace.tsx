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
import { EmailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import type { EmailTemplateEditorProps } from '@template/ui/hooks/email/useEmailTemplateEditor';
import { useEmailTemplateLens } from '@template/ui/hooks/email/useEmailTemplateLens';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { apiMutation } from '@template/ui/lib/apiMutation';
import type { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import type { TenantContext } from '@template/ui/store/types/tenant';

type Props = {
  context: TenantContext;
  template: EmailTemplateReadResponse['data'];
  queries: ReturnType<typeof emailTemplateQueries>;
  drafts: EmailTemplateEditorProps['drafts'];
};

const EditableTemplate = ({ context, template, queries, drafts }: Props) => {
  const copy = useLocalization(emailTemplateEditor);
  const { surface, failed, refreshing } = useEmailTemplateLens(context, template);
  const cache = useQueryClient();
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
    <div className="grid min-w-0 divide-y xl:grid-cols-2 xl:divide-x xl:divide-y-0">
      <EmailTemplateEditor
        template={template}
        drafts={drafts}
        save={save}
        source={surface?.source}
        decoration={surface?.decoration}
        preview={(value) =>
          surface ? (
            <EmailPreview render={queries.preview} draft={{ slug, locale, kind, ...value }} />
          ) : (
            <p role="status" className="p-6 text-sm">
              {copy.loading}
            </p>
          )
        }
      />
      {template.componentSlugs.length > 0 && (
        <p className="px-6 py-3 text-sm text-muted-foreground xl:col-span-2">
          {copy.shared} {template.componentSlugs.join(', ')}
        </p>
      )}
    </div>
  );
};

export const EmailWorkspace = ({ editable, ...props }: Props & { editable: boolean }) => {
  const copy = useLocalization(emailTemplateEditor);
  if (editable) return <EditableTemplate {...props} />;
  const { template, queries } = props;
  const { slug, locale, kind, subject, mjml } = template;
  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="px-6 pt-5 text-sm text-muted-foreground">
        {template.name} · {copy.readOnly}
      </p>
      <EmailPreview render={queries.preview} draft={{ slug, locale, kind, subject, mjml }} />
    </div>
  );
};
