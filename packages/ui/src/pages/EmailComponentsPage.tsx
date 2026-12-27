/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import type { MeReadManyEmailComponentsResponse } from '@template/sdk';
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
import { emailComponentQueries } from '@template/ui/lib/email/emailComponentQueries';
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

type EmailComponent = MeReadManyEmailComponentsResponse['data'][number];

const EmailComponentsContent = ({ context }: { context: AuthenticatedContext }) => {
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const authUserId = auth.user?.id ?? null;
  const queries = useMemo(() => emailComponentQueries(context), [context, authUserId]);
  const { query, pagination } = usePaginatedData(queries.list);
  const [selectedId, setSelectedId] = useState<string>();
  const { owner } = queries;

  const canManage = (component: EmailComponent) =>
    isOwnedBy(component, owner) &&
    permissions.check(
      'emailComponent',
      hydrateOwnedRecordForPermissions(component, auth, context),
      'manage',
    );

  return (
    <>
      <Skeleton query={query}>
        {(page) => {
          if (!page) {
            return <EmailEditorLayout listAriaLabel="Email components" isLoading />;
          }

          const components = page.data;
          const selected =
            components.find((row) => row.id === selectedId) ??
            components.find(canManage) ??
            components[0];

          if (!selected) {
            return (
              <Card>
                <EmptyState
                  icon="lucide:mail"
                  title="No email components yet"
                  description="Reusable email components available to this workspace will appear here."
                />
              </Card>
            );
          }

          const selectedOwned = isOwnedBy(selected, owner);
          const selectedEditable = canManage(selected);

          return (
            <EmailEditorLayout
              listAriaLabel="Email components"
              list={components.map((component) => {
                const isSelected = component.id === selected.id;
                const owned = isOwnedBy(component, owner);
                const ownerLabel = ownerModelLabel(component.ownerModel) ?? component.ownerModel;
                const subtitle = owned
                  ? component.locale
                  : `${component.locale} · Inherited (${ownerLabel})`;
                return (
                  <Button
                    key={component.id}
                    type="button"
                    variant={isSelected ? 'secondary' : 'ghost'}
                    aria-current={isSelected ? 'true' : undefined}
                    className="h-auto shrink-0 justify-between gap-2 px-3 py-3 text-left"
                    onClick={() => setSelectedId(component.id)}
                  >
                    <span className="grid min-w-0 gap-1">
                      <span className="truncate font-mono">{component.slug}</span>
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        {subtitle}
                      </span>
                    </span>
                    {component.missingComponentSlugs.length > 0 && (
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
                        <h2 className="truncate font-mono text-xl font-semibold tracking-tight">
                          {selected.slug}
                        </h2>
                        {!selectedEditable && <Badge tone="muted">Read only</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge tone="muted">{selected.locale}</Badge>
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
                    <pre className="overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-4 font-mono text-xs">
                      {selected.mjml}
                    </pre>
                    {(selected.componentSlugs.length > 0 ||
                      selected.missingComponentSlugs.length > 0 ||
                      selected.expectations.length > 0) && (
                      <div className="space-y-1.5 border-t pt-4 text-sm text-muted-foreground">
                        {selected.componentSlugs.length > 0 && (
                          <p>Components: {selected.componentSlugs.join(', ')}</p>
                        )}
                        {selected.missingComponentSlugs.length > 0 && (
                          <p className="text-destructive">
                            Missing components: {selected.missingComponentSlugs.join(', ')}
                          </p>
                        )}
                        {selected.expectations.length > 0 && (
                          <p>Expected variables: {selected.expectations.join(', ')}</p>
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

export const EmailComponentsPage = () => {
  const context = useAppStore((state) => state.tenant.context);
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);

  if (!hasAuthenticatedContext(context, authUserId)) {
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

  return (
    <Page title="Email components" className="max-w-screen-2xl">
      <EmailComponentsContent key={tenantOwnerScopeKey(context, authUserId)} context={context} />
    </Page>
  );
};
