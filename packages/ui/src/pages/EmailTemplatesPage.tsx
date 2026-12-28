/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import type { MeReadManyEmailTemplatesResponse } from '@template/sdk';
import {
  Badge,
  Button,
  Card,
  DetailPanel,
  EmailEditorLayout,
  EmptyState,
  Page,
  Pagination,
  Skeleton,
} from '@template/ui/components';
import { usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { hydrateOwnedRecordForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';
import {
  hasAuthenticatedContext,
  isOwnedBy,
  tenantOwnerScopeKey,
} from '@template/ui/lib/tenantOwner';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useMemo, useState } from 'react';

type EmailTemplate = MeReadManyEmailTemplatesResponse['data'][number];

const EmailTemplatesContent = ({ context }: { context: AuthenticatedContext }) => {
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const authUserId = auth.user?.id ?? null;
  const queries = useMemo(() => emailTemplateQueries(context), [context, authUserId]);
  const { query, pagination } = usePaginatedData(queries.list);
  const [selectedId, setSelectedId] = useState<string>();
  const { owner } = queries;

  const canManage = (template: EmailTemplate) =>
    isOwnedBy(template, owner) &&
    permissions.check(
      'emailTemplate',
      hydrateOwnedRecordForPermissions(template, auth, context),
      'manage',
    );

  return (
    <>
      <Skeleton query={query}>
        {(page) => {
          if (!page) {
            return <EmailEditorLayout listAriaLabel="Email templates" isLoading />;
          }

          const templates = page.data;
          const selected =
            templates.find((row) => row.id === selectedId) ??
            templates.find(canManage) ??
            templates[0];

          if (!selected) {
            return (
              <Card>
                <EmptyState
                  icon="lucide:mail"
                  title="No email templates yet"
                  description="Email templates available to this workspace will appear here."
                />
              </Card>
            );
          }

          const selectedOwned = isOwnedBy(selected, owner);
          const selectedEditable = canManage(selected);

          return (
            <EmailEditorLayout
              listAriaLabel="Email templates"
              list={templates.map((template) => {
                const isSelected = template.id === selected.id;
                const owned = isOwnedBy(template, owner);
                const ownerLabel = ownerModelLabel(template.ownerModel) ?? template.ownerModel;
                const subtitle = owned
                  ? `${template.slug} · ${template.locale}`
                  : `${template.slug} · ${template.locale} · Inherited (${ownerLabel})`;
                return (
                  <Button
                    key={template.id}
                    type="button"
                    variant={isSelected ? 'secondary' : 'ghost'}
                    aria-current={isSelected ? 'true' : undefined}
                    className="h-auto shrink-0 justify-between gap-2 px-3 py-3 text-left"
                    onClick={() => setSelectedId(template.id)}
                  >
                    <span className="grid min-w-0 gap-1">
                      <span className="truncate">{template.name}</span>
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        {subtitle}
                      </span>
                    </span>
                    {template.missingComponentSlugs.length > 0 && (
                      <Badge tone="warning">Missing</Badge>
                    )}
                  </Button>
                );
              })}
              detail={
                <DetailPanel
                  key={selected.id}
                  header={
                    <div className="min-w-0 space-y-1.5 px-6 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-xl font-semibold tracking-tight">
                          {selected.name}
                        </h2>
                        {!selectedEditable && <Badge tone="muted">Read only</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                          {selected.slug}
                        </code>
                        <Badge tone="muted">{selected.locale}</Badge>
                        <Badge tone="muted">{selected.kind}</Badge>
                        {!selectedOwned && (
                          <Badge tone="muted">
                            Inherited ·{' '}
                            {ownerModelLabel(selected.ownerModel) ?? selected.ownerModel}
                          </Badge>
                        )}
                        {selected.ownerModel === 'Organization' && (
                          <Badge tone="muted">
                            {selected.inheritToSpaces ? 'Inherited by spaces' : 'Organization only'}
                          </Badge>
                        )}
                      </div>
                    </div>
                  }
                >
                  <div className="min-w-0 space-y-4 p-6">
                    <p className="text-sm font-medium">{selected.subject || 'No subject'}</p>
                    <pre className="overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-4 font-mono text-xs">
                      {selected.mjml}
                    </pre>
                    {(selected.componentSlugs.length > 0 ||
                      selected.missingComponentSlugs.length > 0) && (
                      <div className="space-y-1.5 border-t pt-4 text-sm text-muted-foreground">
                        {selected.componentSlugs.length > 0 && (
                          <p>Components: {selected.componentSlugs.join(', ')}</p>
                        )}
                        {selected.missingComponentSlugs.length > 0 && (
                          <p className="text-destructive">
                            Missing components: {selected.missingComponentSlugs.join(', ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </DetailPanel>
              }
            />
          );
        }}
      </Skeleton>
      {pagination && <Pagination {...pagination} />}
    </>
  );
};

export const EmailTemplatesPage = () => {
  const context = useAppStore((state) => state.tenant.context);
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);

  if (!hasAuthenticatedContext(context, authUserId)) {
    return (
      <Page title="Email templates" className="max-w-screen-2xl">
        <Card>
          <EmptyState
            icon="lucide:mail"
            title="Select a workspace"
            description="Sign in to view email templates."
          />
        </Card>
      </Page>
    );
  }

  return (
    <Page title="Email templates" className="max-w-screen-2xl">
      <EmailTemplatesContent key={tenantOwnerScopeKey(context, authUserId)} context={context} />
    </Page>
  );
};
