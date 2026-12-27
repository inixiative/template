/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:shared, primitive:authz
 */
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AccessorName } from '@template/db';
import {
  type AssembledSettingItem,
  assembleResourceSettings,
  diffSettingDrafts,
  isSettingLeaf,
  type RawSettingRow,
  type SettingBranch,
  type SettingResourceKinds,
  type SettingTree,
  settingChildrenFor,
} from '@template/shared/settings';
import { indexBy } from '@template/shared/utils/indexBy';
import { Button, CardContentSkeleton } from '@template/ui/components/primitives';
import { SettingField } from '@template/ui/components/settings/SettingField';
import { describeError } from '@template/ui/lib/describeError';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import type {
  ResourceSettingQueries,
  SettingExplicitTarget,
  SettingListQueryParams,
} from '@template/ui/lib/settingContextQueries';
import { settingTargetRecordForTenantContext } from '@template/ui/lib/settingTargetRecordForTenantContext';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { lowerFirst, omit } from 'es-toolkit';
import { type ReactNode, useCallback, useMemo, useState } from 'react';

type SettingTreeFieldsProps = {
  context?: AuthenticatedContext;
  target?: SettingExplicitTarget;
  path?: SettingListQueryParams['path'];
  readOnlyMessage?: string;
  queries: ResourceSettingQueries;
  queryKey: QueryKey;
  kinds: SettingResourceKinds;
  tree?: SettingTree;
  root?: SettingBranch;
  settings?: readonly RawSettingRow[];
};

export const SettingTreeFields = ({
  context,
  target,
  path,
  readOnlyMessage = 'You do not have permission to edit this setting.',
  queries,
  queryKey,
  kinds,
  tree,
  root,
  settings,
}: SettingTreeFieldsProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);

  const items = useMemo(
    () => (tree ? assembleResourceSettings(tree, settings ?? [], { kinds, path }) : []),
    [tree, settings, kinds, path],
  );
  const itemsByKey = useMemo(() => indexBy(items, (item) => item.key), [items]);
  const pathSegments = useMemo(() => (path ? path.split('.') : []), [path]);

  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [invalidKeys, setInvalidKeys] = useState<Record<string, boolean>>({});
  const [resetVersion, setResetVersion] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hydratedTarget = useMemo(() => {
    const record = context
      ? settingTargetRecordForTenantContext(queries.resourceModel, context, auth)
      : target?.record;
    return (
      record &&
      hydrateSettingTargetForPermissions(
        queries.resourceModel,
        record as Record<string, unknown>,
        auth,
        context ?? tenantContext,
      )
    );
  }, [queries.resourceModel, target, context, auth, tenantContext]);

  const canManageItem = (item: AssembledSettingItem): boolean =>
    Boolean(
      hydratedTarget &&
        permissions.check(
          lowerFirst(queries.resourceModel) as AccessorName,
          hydratedTarget,
          item.manage,
        ),
    );

  const dirtyItems = useMemo(() => diffSettingDrafts(items, drafts), [items, drafts]);
  const hasInvalidFields = useMemo(() => Object.values(invalidKeys).some(Boolean), [invalidKeys]);

  const handleFieldValidityChange = useCallback((key: string, isValid: boolean) => {
    setInvalidKeys((previous) => {
      if (Boolean(previous[key]) === !isValid) return previous;
      if (isValid) return omit(previous, [key]);
      return { ...previous, [key]: true };
    });
  }, []);

  const saveMutation = useMutation({
    mutationFn: (items: typeof dirtyItems) => queries.updateMany.mutationFn({ body: items }),
    onSuccess: () => {
      setDrafts({});
      setInvalidKeys({});
      setResetVersion((version) => version + 1);
      setErrorMessage(null);
      setStatusMessage('Settings saved');
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      setStatusMessage(null);
      setErrorMessage(describeError(err).message);
    },
  });

  const resetMutation = useMutation({
    mutationFn: ({ id }: { id: string; key: string }) =>
      queries.delete.mutationFn({ path: { id } }),
    onSuccess: (_data, variables) => {
      setDrafts((previous) => omit(previous, [variables.key]));
      setInvalidKeys((previous) => omit(previous, [variables.key]));
      setResetVersion((version) => version + 1);
      setErrorMessage(null);
      setStatusMessage('Setting reset to default');
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      setStatusMessage(null);
      setErrorMessage(describeError(err).message);
    },
  });

  const anyEditable = items.some(canManageItem);

  const renderField = (item: AssembledSettingItem) => {
    const editable = canManageItem(item);
    const storedId = item.settingId;
    return (
      <SettingField
        key={item.key}
        item={item}
        value={item.key in drafts ? drafts[item.key] : item.value}
        resetVersion={resetVersion}
        disabled={!editable}
        disabledText={!editable ? readOnlyMessage : undefined}
        isResetting={resetMutation.isPending && resetMutation.variables?.key === item.key}
        onValidityChange={(isValid) => handleFieldValidityChange(item.key, isValid)}
        onChange={(nextValue) => {
          setStatusMessage(null);
          setErrorMessage(null);
          setDrafts((previous) => ({ ...previous, [item.key]: nextValue }));
        }}
        onReset={storedId ? () => resetMutation.mutate({ id: storedId, key: item.key }) : undefined}
      />
    );
  };

  const renderBranch = (branch: SettingBranch, segments: readonly string[]): ReactNode[] =>
    Object.entries(settingChildrenFor(branch, kinds)).flatMap(([name, node]): ReactNode[] => {
      const childSegments = [...segments, name];
      if (isSettingLeaf(node)) {
        const item = itemsByKey.get(childSegments.join('.'));
        return item ? [renderField(item)] : [];
      }
      const children = renderBranch(node, childSegments);
      if (children.length === 0) return [];
      return [
        <section
          key={childSegments.join('.')}
          className="space-y-4"
          data-testid={`setting-branch-${childSegments.join('.')}`}
        >
          {node.__label ? (
            <h3 className="text-sm font-semibold text-foreground">{node.__label}</h3>
          ) : null}
          {children}
        </section>,
      ];
    });

  const renderSettingsAtPath = () => {
    if (root) return renderBranch(root, pathSegments);
    const leafKey = pathSegments.join('.');
    if (itemsByKey.has(leafKey))
      return renderField(itemsByKey.get(leafKey) as AssembledSettingItem);
    return null;
  };

  if (!tree) return <CardContentSkeleton />;

  return (
    <div className="space-y-5">
      {renderSettingsAtPath()}

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}
      {statusMessage ? (
        <p role="status" className="text-sm text-muted-foreground">
          {statusMessage}
        </p>
      ) : null}

      {anyEditable ? (
        <div className="flex items-center justify-end gap-2 pt-2">
          {dirtyItems.length > 0 || hasInvalidFields ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => {
                setDrafts({});
                setInvalidKeys({});
                setResetVersion((version) => version + 1);
                setErrorMessage(null);
              }}
            >
              Discard
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            disabled={dirtyItems.length === 0 || hasInvalidFields || saveMutation.isPending}
            onClick={() => saveMutation.mutate(dirtyItems)}
          >
            {saveMutation.isPending ? 'Saving…' : 'Save settings'}
          </Button>
        </div>
      ) : null}
    </div>
  );
};
