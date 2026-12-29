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
  EmailComponentEditor,
  EmailEditorLayout,
  EmptyState,
  Page,
  Pagination,
  Skeleton,
} from '@template/ui/components';
import { usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { usePermissions } from '@template/ui/hooks/usePermissions';
import {
  type EmailComponentRecord,
  emailComponentQueries,
} from '@template/ui/lib/email/emailComponentQueries';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';
import { isAuthenticatedTenantContext, tenantContextToKey } from '@template/ui/lib/tenantContext';
import { EDITOR_DRAFT, editorKey, useAppStore } from '@template/ui/store';
import { useState } from 'react';

const EmailComponentsWorkspace = () => {
  const { context, ownerKey, canCreate, isOwnedRecord, canManageRecord } =
    usePermissions('emailComponent');
  const editorRecords = useAppStore((state) => state.editors.emailComponent.records);
  const queries = emailComponentQueries(context);
  const { query, pagination } = usePaginatedData(queries.list);
  const [selectedId, setSelectedId] = useState<string>();
  const [isCreating, setIsCreating] = useState(false);
  const [pendingCreated, setPendingCreated] = useState<EmailComponentRecord>();
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(() => new Set());

  const draftKey = editorKey({ ownerKey, id: EDITOR_DRAFT });
  const hasNewDraft = Boolean(editorRecords[draftKey]?.isDirty);
  const creating = isCreating && canCreate;
  const showNewDraftItem = canCreate && (creating || hasNewDraft);

  const handleCreated = (created: EmailComponentRecord) => {
    setPendingCreated(created);
    setIsCreating(false);
    setSelectedId(created.id);
  };

  const handleDeleted = (id: string) => {
    setDeletedIds((prev) => new Set(prev).add(id));
    setPendingCreated((prev) => (prev?.id === id ? undefined : prev));
    setSelectedId(undefined);
  };

  return (
    <Page
      title="Email components"
      className="max-w-screen-2xl"
      actions={
        canCreate ? (
          <Button type="button" size="sm" onClick={() => setIsCreating(true)}>
            New component
          </Button>
        ) : undefined
      }
    >
      <Skeleton query={query}>
        {(page) => {
          if (!page) {
            return <EmailEditorLayout listAriaLabel="Email components" isLoading />;
          }

          const visibleComponents = page.data.filter((row) => !deletedIds.has(row.id));
          const components =
            pendingCreated &&
            !deletedIds.has(pendingCreated.id) &&
            !visibleComponents.some((row) => row.id === pendingCreated.id)
              ? [
                  pendingCreated,
                  ...visibleComponents.filter(
                    (row) =>
                      !(row.slug === pendingCreated.slug && row.locale === pendingCreated.locale),
                  ),
                ]
              : visibleComponents;
          const selected = creating
            ? undefined
            : (components.find((row) => row.id === selectedId) ??
              components.find(canManageRecord) ??
              components[0]);

          if (!creating && !selected) {
            return (
              <Card>
                <EmptyState
                  icon="lucide:mail"
                  title="No email components yet"
                  description="Reusable email components available to this workspace will appear here."
                  action={
                    canCreate
                      ? { label: 'New component', onClick: () => setIsCreating(true) }
                      : undefined
                  }
                />
              </Card>
            );
          }

          const detail =
            creating || !selected ? (
              <EmailComponentEditor
                key="new"
                onCreated={handleCreated}
                onCancelDraft={() => setIsCreating(false)}
              />
            ) : (
              <EmailComponentEditor
                key={selected.id}
                component={selected}
                onCreated={handleCreated}
                onDeleted={handleDeleted}
              />
            );

          return (
            <EmailEditorLayout
              listAriaLabel="Email components"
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
                        <span className="truncate">New component</span>
                        <span className="truncate text-xs font-normal text-muted-foreground">
                          Draft
                        </span>
                      </span>
                      {hasNewDraft && <Badge tone="warning">Unsaved</Badge>}
                    </Button>
                  )}
                  {components.map((component) => {
                    const isSelected = !creating && component.id === selected?.id;
                    const owned = isOwnedRecord(component);
                    const ownerLabel =
                      ownerModelLabel(component.ownerModel) ?? component.ownerModel;
                    const subtitle = owned
                      ? component.locale
                      : `${component.locale} · Inherited (${ownerLabel})`;
                    const isDirty = Boolean(
                      editorRecords[editorKey({ ownerKey, id: component.id })]?.isDirty,
                    );
                    return (
                      <Button
                        key={component.id}
                        type="button"
                        variant={isSelected ? 'secondary' : 'ghost'}
                        aria-current={isSelected ? 'true' : undefined}
                        className="h-auto shrink-0 justify-between gap-2 px-3 py-3 text-left"
                        onClick={() => {
                          setIsCreating(false);
                          setPendingCreated(undefined);
                          setSelectedId(component.id);
                        }}
                      >
                        <span className="grid min-w-0 gap-1">
                          <span className="truncate font-mono">{component.slug}</span>
                          <span className="truncate text-xs font-normal text-muted-foreground">
                            {subtitle}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          {isDirty && <Badge tone="warning">Unsaved</Badge>}
                          {component.missingComponentSlugs.length > 0 && (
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
    </Page>
  );
};

export const EmailComponentsPage = () => {
  const context = useAppStore((state) => state.tenant.context);
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);

  if (!isAuthenticatedTenantContext(context, authUserId)) {
    return (
      <Page title="Email components" className="max-w-screen-2xl">
        <Card>
          <EmptyState
            icon="lucide:mail"
            title="Select a workspace"
            description="Sign in to view email components."
          />
        </Card>
      </Page>
    );
  }

  return <EmailComponentsWorkspace key={tenantContextToKey(context, authUserId)} />;
};
