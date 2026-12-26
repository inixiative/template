/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:shared
 */
import { hashKey, queryOptions } from '@tanstack/react-query';
import {
  isSettingLeaf,
  type SettingBranch,
  type SettingResourceKinds,
  type SettingTree,
  settingNodesAlongKey,
  settingResourceKindsOf,
  settingsIn,
} from '@template/shared/settings';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives';
import { SettingTreeFields } from '@template/ui/components/settings/SettingTreeFields';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { settingCatalogQueryOptions } from '@template/ui/lib/masterData';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import {
  type SettingExplicitTarget,
  type SettingListQueryParams,
  settingContextQueries,
  settingQueriesForTarget,
} from '@template/ui/lib/settingContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useMemo } from 'react';

export type SettingTreeViewProps = (
  | { context: AuthenticatedContext; ownership?: MyMembershipOwnership; target?: undefined }
  | { target: SettingExplicitTarget; context?: undefined; ownership?: undefined }
) & {
  path?: SettingListQueryParams['path'];
  title?: string;
  description?: string;
  readOnlyMessage?: string;
  hideWhenEmpty?: boolean;
};

const settingBranchAt = (
  tree: SettingTree | undefined,
  path: string | undefined,
  kinds: SettingResourceKinds,
): SettingBranch | undefined => {
  const node = tree && settingNodesAlongKey(tree, path ?? '', kinds)?.at(-1);
  return node && !isSettingLeaf(node) ? node : undefined;
};

export const SettingTreeView = ({
  hideWhenEmpty = true,
  title,
  description,
  context,
  ownership,
  target,
  path,
  readOnlyMessage,
}: SettingTreeViewProps) => {
  const queries = useMemo(
    () =>
      target
        ? settingQueriesForTarget(target)
        : settingContextQueries(context as AuthenticatedContext, ownership),
    [context, ownership, target],
  );
  const kinds = useMemo<SettingResourceKinds>(
    () =>
      settingResourceKindsOf(queries.resourceModel, {
        provider: target?.integrationProvider,
        key: target?.integrationFamilyKey,
      }),
    [queries.resourceModel, target?.integrationProvider, target?.integrationFamilyKey],
  );
  const queryKey = queries.readManyQueryKey(path ? { path } : undefined);
  const settingsQuery = queryOptions({ queryKey, queryFn: queries.readManyQueryFn });
  const catalog = useLoadedData(settingCatalogQueryOptions);
  const tree = catalog?.trees[queries.resourceModel];
  const hasSettings = Boolean(tree && settingsIn(tree, kinds, path).length);
  if (catalog && !hasSettings && hideWhenEmpty) return null;

  const root = settingBranchAt(tree, path, kinds);
  const branchLabel = path ? root?.__label : undefined;

  return (
    <Card data-testid={`resource-settings-${queries.resourceModel}`}>
      <CardHeader>
        <CardTitle>{title ?? branchLabel ?? 'Settings'}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <Skeleton query={settingCatalogQueryOptions}>
          {() =>
            catalog && !hasSettings ? null : (
              <Skeleton query={{ ...settingsQuery, enabled: hasSettings }}>
                {(settings) => (
                  <SettingTreeFields
                    key={hashKey(queryKey)}
                    context={context}
                    target={target}
                    path={path}
                    readOnlyMessage={readOnlyMessage}
                    queries={queries}
                    queryKey={queryKey}
                    kinds={kinds}
                    tree={tree}
                    root={root}
                    settings={settings?.data}
                  />
                )}
              </Skeleton>
            )
          }
        </Skeleton>
      </CardContent>
    </Card>
  );
};
