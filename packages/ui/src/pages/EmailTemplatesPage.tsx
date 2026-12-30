/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import {
  Badge,
  Button,
  Card,
  EmailEditorLayout,
  EmailTemplateEditor,
  EmptyState,
  Page,
  Pagination,
  Skeleton,
  TenantOwnerTabs,
} from '@template/ui/components';
import { useHasTenantMembership } from '@template/ui/hooks';
import { usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { usePermissions } from '@template/ui/hooks/usePermissions';
import {
  authenticatedContextToMembershipOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';
import { isAuthenticatedTenantContext, tenantContextToKey } from '@template/ui/lib/tenantContext';
import { EDITOR_DRAFT, editorKey, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useState } from 'react';

const EmailTemplatesWorkspace = ({ ownerModel }: { ownerModel?: OwnerModel }) => {
  const { context, ownerKey, canCreate, isOwnedRecord, canManageRecord } = usePermissions(
    'emailTemplate',
    undefined,
    ownerModel,
  );
  const editorRecords = useAppStore((state) => state.editors.emailTemplate.records);
  const queries = emailTemplateQueries(context, { ownerModel });
  const { query, pagination } = usePaginatedData(queries.list);
  const [selectedId, setSelectedId] = useState<string>();
  const [isCreating, setIsCreating] = useState(false);

  const draftKey = editorKey({ ownerKey, id: EDITOR_DRAFT });
  const hasNewDraft = Boolean(editorRecords[draftKey]?.isDirty);
  const creating = isCreating && canCreate;
  const showNewDraftItem = canCreate && (creating || hasNewDraft);

  return (
    <div className="space-y-4">
      {canCreate && (
        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={() => setIsCreating(true)}>
            New template
          </Button>
        </div>
      )}
      <Skeleton query={query}>
        {(page) => {
          if (!page) {
            return <EmailEditorLayout listAriaLabel="Email templates" isLoading />;
          }

          const templates = page.data;
          const selected = creating
            ? undefined
            : (templates.find((row) => row.id === selectedId) ??
              templates.find(canManageRecord) ??
              templates[0]);

          if (!creating && !selected) {
            return (
              <Card>
                <EmptyState
                  icon="lucide:mail"
                  title="No email templates yet"
                  description="Email templates available to this workspace will appear here."
                  action={
                    canCreate
                      ? { label: 'New template', onClick: () => setIsCreating(true) }
                      : undefined
                  }
                />
              </Card>
            );
          }

          const detail =
            creating || !selected ? (
              <EmailTemplateEditor
                key="new"
                ownerModel={ownerModel}
                onCreated={(id) => {
                  setIsCreating(false);
                  setSelectedId(id);
                }}
                onCancelDraft={() => setIsCreating(false)}
              />
            ) : (
              <EmailTemplateEditor
                key={selected.id}
                template={selected}
                ownerModel={ownerModel}
                onCreated={(id) => setSelectedId(id)}
                onDeleted={() => setSelectedId(undefined)}
              />
            );

          return (
            <EmailEditorLayout
              listAriaLabel="Email templates"
              list={
                <>
                  {showNewDraftItem && (
                    <Button
                      type="button"
                      variant={creating ? 'secondary' : 'ghost'}
                      aria-current={creating ? 'true' : undefined}
                      className="h-auto shrink-0 justify-between gap-2 px-3 py-3 text-left"
                      onClick={() => setIsCreating(true)}
                    >
                      <span className="grid min-w-0 gap-1">
                        <span className="truncate">New template</span>
                        <span className="truncate text-xs font-normal text-muted-foreground">
                          Draft
                        </span>
                      </span>
                      {hasNewDraft && <Badge tone="warning">Unsaved</Badge>}
                    </Button>
                  )}
                  {templates.map((template) => {
                    const isSelected = !creating && template.id === selected?.id;
                    const owned = isOwnedRecord(template);
                    const ownerLabel = ownerModelLabel(template.ownerModel) ?? template.ownerModel;
                    const subtitle = owned
                      ? `${template.slug} · ${template.locale}`
                      : `${template.slug} · ${template.locale} · Inherited (${ownerLabel})`;
                    const isDirty = Boolean(
                      editorRecords[editorKey({ ownerKey, id: template.id })]?.isDirty,
                    );
                    return (
                      <Button
                        key={template.id}
                        type="button"
                        variant={isSelected ? 'secondary' : 'ghost'}
                        aria-current={isSelected ? 'true' : undefined}
                        className="h-auto shrink-0 justify-between gap-2 px-3 py-3 text-left"
                        onClick={() => {
                          setIsCreating(false);
                          setSelectedId(template.id);
                        }}
                      >
                        <span className="grid min-w-0 gap-1">
                          <span className="truncate">{template.name}</span>
                          <span className="truncate text-xs font-normal text-muted-foreground">
                            {subtitle}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          {isDirty && <Badge tone="warning">Unsaved</Badge>}
                          {template.missingComponentSlugs.length > 0 && (
                            <Badge tone="warning">Missing</Badge>
                          )}
                        </span>
                      </Button>
                    );
                  })}
                </>
              }
              detail={detail}
            />
          );
        }}
      </Skeleton>
      {pagination && <Pagination {...pagination} />}
    </div>
  );
};

const EmailTemplatesSection = ({ context }: { context: AuthenticatedContext }) => {
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context) ?? undefined;

  if (!tenant) {
    return <EmailTemplatesWorkspace />;
  }

  return (
    <TenantOwnerTabs
      tenantLabel={`${tenant.name}'s templates`}
      memberLabel={`Yours in ${tenant.name}`}
      hasMembership={hasMembership}
      renderTenant={() => <EmailTemplatesWorkspace key={`${tenant.id}:tenant`} />}
      renderMember={() => (
        <EmailTemplatesWorkspace key={`${tenant.id}:member`} ownerModel={membershipOwnerModel} />
      )}
    />
  );
};

export const EmailTemplatesPage = () => {
  const context = useAppStore((state) => state.tenant.context);
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);

  if (!isAuthenticatedTenantContext(context, authUserId)) {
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
      <EmailTemplatesSection key={tenantContextToKey(context, authUserId)} context={context} />
    </Page>
  );
};
