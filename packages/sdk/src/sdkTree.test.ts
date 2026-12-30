import { describe, expect, it } from 'bun:test';
import {
  adminOrganizationReadMany,
  adminOrganizationReadManyQueryKey,
  integrationFamilyReadManySettings,
  integrationFamilyReadManySettingsQueryKey,
  meReadManyTokens,
  meReadManyTokensQueryKey,
  meSharedManyArtifacts,
  meSharedManyArtifactsQueryKey,
  meTwoFactorTotpStart,
  organizationReadAuthProvider,
  organizationReadAuthProviderQueryKey,
  organizationReadManySegments,
  organizationReadManySegmentsQueryKey,
  organizationSharedManyArtifacts,
  organizationSharedManyArtifactsQueryKey,
  projectIntegrationUpdateManySettings,
  sdk,
  spaceSentManyInquiries,
  spaceSentManyInquiriesQueryKey,
  tokenDelete,
} from '@template/sdk';
import openApiSpec from '@template/sdk/openapi.gen.json';

type OpenApiSpec = {
  paths?: Record<
    string,
    Record<string, { operationId?: string; 'x-static'?: boolean } | undefined>
  >;
};

type SdkLeaf = {
  fn: (...args: never[]) => unknown;
  queryKey?: (...args: never[]) => readonly [{ _id: string }];
  static?: true;
};

const isLeaf = (node: unknown): node is SdkLeaf =>
  typeof node === 'object' && node !== null && 'fn' in node && typeof node.fn === 'function';

const collectLeaves = (
  node: Record<string, unknown>,
  prefix: string[] = [],
): { path: string; leaf: SdkLeaf }[] => {
  const results: { path: string; leaf: SdkLeaf }[] = [];
  for (const [key, value] of Object.entries(node)) {
    const next = [...prefix, key];
    if (isLeaf(value)) {
      results.push({ path: next.join('.'), leaf: value });
    } else if (typeof value === 'object' && value !== null) {
      results.push(...collectLeaves(value as Record<string, unknown>, next));
    }
  }
  return results;
};

const getOperationIds = new Set<string>();
const nonGetOperationIds = new Set<string>();
const staticOperationIds = new Set<string>();

for (const pathItem of Object.values((openApiSpec as OpenApiSpec).paths ?? {})) {
  for (const [method, op] of Object.entries(pathItem)) {
    if (!op?.operationId) continue;
    if (method === 'get') getOperationIds.add(op.operationId);
    else nonGetOperationIds.add(op.operationId);
    if (op['x-static'] === true) staticOperationIds.add(op.operationId);
  }
}

describe('sdk tree', () => {
  it('maps direct, submodel, versioned, and admin operations to their generated functions and query keys', () => {
    expect(sdk.me.token.readMany.fn).toBe(meReadManyTokens);
    expect(sdk.me.token.readMany.queryKey).toBe(meReadManyTokensQueryKey);
    expect(sdk.v1.me.token.readMany).toBe(sdk.me.token.readMany);

    expect(sdk.integrationFamily.setting.readMany.fn).toBe(integrationFamilyReadManySettings);
    expect(sdk.integrationFamily.setting.readMany.queryKey).toBe(
      integrationFamilyReadManySettingsQueryKey,
    );

    expect(sdk.projectIntegration.setting.updateMany.fn).toBe(projectIntegrationUpdateManySettings);
    expect('queryKey' in sdk.projectIntegration.setting.updateMany).toBe(false);

    expect(sdk.organization.segment.readMany.fn).toBe(organizationReadManySegments);
    expect(sdk.organization.segment.readMany.queryKey).toBe(organizationReadManySegmentsQueryKey);

    expect(sdk.organization.authProvider.read.fn).toBe(organizationReadAuthProvider);
    expect(sdk.organization.authProvider.read.queryKey).toBe(organizationReadAuthProviderQueryKey);

    expect(sdk.space.inquiry.sentMany.fn).toBe(spaceSentManyInquiries);
    expect(sdk.space.inquiry.sentMany.queryKey).toBe(spaceSentManyInquiriesQueryKey);

    expect(sdk.me.artifact.sharedMany.fn).toBe(meSharedManyArtifacts);
    expect(sdk.me.artifact.sharedMany.queryKey).toBe(meSharedManyArtifactsQueryKey);
    expect(sdk.organization.artifact.sharedMany.fn).toBe(organizationSharedManyArtifacts);
    expect(sdk.organization.artifact.sharedMany.queryKey).toBe(
      organizationSharedManyArtifactsQueryKey,
    );

    expect(sdk.token.delete.fn).toBe(tokenDelete);
    expect(sdk.me.twoFactorTotpStart.fn).toBe(meTwoFactorTotpStart);

    expect(sdk.admin.organization.readMany.fn).toBe(adminOrganizationReadMany);
    expect(sdk.admin.organization.readMany.queryKey).toBe(adminOrganizationReadManyQueryKey);
  });

  it('resolves top-level modules directly to the latest version (v1) and covers every OpenAPI operationId once', () => {
    for (const [mod, branch] of Object.entries(sdk.v1)) {
      expect((sdk as Record<string, unknown>)[mod]).toBe(branch);
    }

    const leaves = [
      ...collectLeaves(sdk.v1 as unknown as Record<string, unknown>, ['v1']),
      ...collectLeaves(sdk.admin as unknown as Record<string, unknown>, ['admin']),
    ];
    const seen = new Map<string, string>();

    for (const { path, leaf } of leaves) {
      const opId = leaf.fn.name;
      expect(seen.has(opId)).toBe(false);
      seen.set(opId, path);

      if (getOperationIds.has(opId)) {
        expect(typeof leaf.queryKey).toBe('function');
        const key = (leaf.queryKey as (opts?: { path?: { id: string } }) => [{ _id: string }])(
          opId.startsWith('me') ? undefined : { path: { id: 'test-id' } },
        );
        expect(key[0]._id).toBe(opId);
      } else {
        expect(nonGetOperationIds.has(opId)).toBe(true);
        expect('queryKey' in leaf).toBe(false);
      }

      if (staticOperationIds.has(opId)) {
        expect(leaf.static).toBe(true);
      } else {
        expect('static' in leaf).toBe(false);
      }
    }

    expect(sdk.contact.info.static).toBe(true);
    expect(sdk.authProvider.readMany.static).toBe(true);
    expect('static' in sdk.organization.read).toBe(false);
    expect('static' in sdk.organization.authProvider.read).toBe(false);

    const expectedOpIds = [...getOperationIds, ...nonGetOperationIds].sort();
    expect([...seen.keys()].sort()).toEqual(expectedOpIds);
  });
});
