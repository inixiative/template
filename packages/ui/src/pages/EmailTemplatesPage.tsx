/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import type { EmailTemplateReadResponse } from '@template/sdk';
import { Page, Skeleton } from '@template/ui/components';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import { EmailWorkspace } from '@template/ui/components/email/EmailWorkspace';
import { MasterDetailLayout } from '@template/ui/components/layout/MasterDetailLayout';
import { Badge } from '@template/ui/components/primitives/Badge';
import { Button } from '@template/ui/components/primitives/Button';
import { Pagination } from '@template/ui/components/primitives/Pagination';
import { draftsForOwner, EmailDraftsContext } from '@template/ui/hooks/email/EmailDraftsProvider';
import type { EmailTemplateEditorProps } from '@template/ui/hooks/email/useEmailTemplateEditor';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { useBreakpoint } from '@template/ui/hooks/useMediaQuery';
import { usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { hydrateOwnedRecordForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { useContext, useMemo, useState } from 'react';
import { useStore } from 'zustand';

type Template = EmailTemplateReadResponse['data'];
type Drafts = EmailTemplateEditorProps['drafts'];
type Queries = ReturnType<typeof emailTemplateQueries>;

const DraftBadge = ({ id, drafts }: { id: string; drafts: Drafts }) => {
  const copy = useLocalization(emailTemplateEditor);
  const dirty = useStore(drafts.store, (state) => state.has(id));
  return dirty ? <Badge tone="warning">{copy.draft}</Badge> : null;
};

const TemplateLibrary = ({
  context,
  queries,
  drafts,
  samples,
  canPreview,
}: {
  context: TenantContext;
  queries: Queries;
  drafts: Drafts;
  samples: ReturnType<typeof draftsForOwner>['samples'];
  canPreview: boolean;
}) => {
  const copy = useLocalization(emailTemplateEditor);
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const { query, pagination } = usePaginatedData(queries.list);
  const [selected, setSelected] = useState<string>();
  const wide = useBreakpoint('xl');
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState('preview');
  const { owner } = queries;
  const owned = (row: Template) =>
    row.ownerModel === owner.ownerModel &&
    row.organizationId === owner.organizationId &&
    row.spaceId === owner.spaceId &&
    row.userId === owner.userId;
  const editable = (row: Template) =>
    canPreview &&
    owned(row) &&
    permissions.check(
      'emailTemplate',
      hydrateOwnedRecordForPermissions(row, auth, context),
      'manage',
    );
  return (
    <Skeleton query={{ ...query, placeholderData: undefined }}>
      {(page) => {
        if (!page) return null;
        const rows = page.data;
        const template = rows.find((row) => row.id === selected) ?? rows.find(editable) ?? rows[0];
        if (!template) return <p className="text-sm text-muted-foreground">{copy.none}</p>;
        const master = (
          <nav
            aria-label={copy.templates}
            className="flex gap-1 overflow-auto border-b p-3 xl:flex-col xl:border-b-0"
          >
            {rows.map((row) => (
              <Button
                type="button"
                key={row.id}
                variant={row.id === template.id ? 'secondary' : 'ghost'}
                aria-current={row.id === template.id ? 'true' : undefined}
                className="h-auto shrink-0 justify-between gap-2 px-3 py-3 text-left"
                onClick={() => setSelected(row.id)}
              >
                <span className="grid min-w-0 gap-1">
                  <span className="truncate">{row.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {owned(row)
                      ? row.locale
                      : `${copy.inherited} · ${row.ownerModel} · ${row.locale}`}
                  </span>
                </span>
                {editable(row) && <DraftBadge id={row.id} drafts={drafts} />}
              </Button>
            ))}
          </nav>
        );
        return (
          <>
            <div className="min-w-0 overflow-hidden rounded-xl border bg-background">
              {!wide && master}
              <MasterDetailLayout
                className="h-[max(36rem,calc(100dvh-16rem))]"
                master={wide && master}
                detail={
                  canPreview ? (
                    <EmailWorkspace
                      key={template.id}
                      template={template}
                      drafts={drafts}
                      samples={samples}
                      drawer={{ collapsed, setCollapsed, tab, setTab }}
                      context={context}
                      queries={queries}
                      editable={editable(template)}
                    />
                  ) : (
                    <div className="min-w-0 space-y-4 p-6">
                      <p className="text-sm text-muted-foreground">{copy.readOnly}</p>
                      <h2 className="font-semibold">{template.subject}</h2>
                      <pre className="whitespace-pre-wrap break-words text-sm">{template.mjml}</pre>
                    </div>
                  )
                }
              />
            </div>
            {pagination && <Pagination {...pagination} />}
          </>
        );
      }}
    </Skeleton>
  );
};

export const EmailTemplatesPage = () => {
  const context = useAppStore((state) => state.tenant.context);
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const session = useContext(EmailDraftsContext);
  const queries = useMemo(() => {
    if (!session || context.type === 'public') return null;
    const queries = emailTemplateQueries(context);
    const { list } = queries;
    return { ...queries, list: { ...list, queryKey: [...list.queryKey, session.key] } };
  }, [context, session]);
  const copy = useLocalization(emailTemplateEditor);
  if (!session || !queries)
    return (
      <p role="status" className="p-6 text-sm">
        {copy.loading}
      </p>
    );
  const target = hydrateOwnedRecordForPermissions({ id: '', ...queries.owner }, auth, context);
  const canPreview = permissions.check('emailTemplate', target, 'create');
  const { drafts, samples } = draftsForOwner(session, queries.owner);
  return (
    <Page
      title={copy.templates}
      description={canPreview ? copy.description : copy.readOnly}
      className="max-w-screen-2xl"
    >
      <TemplateLibrary
        key={JSON.stringify([session.key, queries.owner])}
        queries={queries}
        context={context}
        drafts={drafts}
        samples={samples}
        canPreview={canPreview}
      />
    </Page>
  );
};
