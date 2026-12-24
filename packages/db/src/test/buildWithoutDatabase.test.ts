/**
 * @atlas
 * @kind test
 * @partOf primitive:testFactories
 * @uses infrastructure:prisma
 */
import { expect, expectTypeOf, test } from 'bun:test';
import {
  buildInquiry,
  buildIntegration,
  buildOrganizationUser,
  buildProject,
  buildToken,
} from '@template/db/test';
import type { BuildOverrides, ModelOf } from '@template/db/test/factoryTypes';

test('built parents supply ancestor owner keys through multiple levels without a stored record', async () => {
  const { entity: membership } = await buildOrganizationUser();
  const { organizationId, userId } = membership;
  const { entity: integration } = await buildIntegration({
    ownerModel: 'OrganizationUser',
    organizationId,
    userId,
  });
  const { entity: token } = await buildToken(
    { ownerModel: 'Integration', organizationId: 'ignored' },
    { integration },
  );
  expect(token).toMatchObject({
    integrationId: integration.id,
    organizationId,
    userId,
    spaceId: null,
  });
  const { entity: inquiry } = await buildInquiry(
    { sourceModel: 'Token', targetModel: 'Integration' },
    { token, integration },
  );
  expect(inquiry).toMatchObject({
    sourceTokenId: token.id,
    sourceOrganizationId: organizationId,
    sourceUserId: userId,
    targetIntegrationId: integration.id,
    targetOrganizationId: organizationId,
    targetUserId: userId,
  });
});

test('an ID alone or an unrelated parent cannot supply ancestor owner keys', async () => {
  const { entity: integration } = await buildIntegration({
    ownerModel: 'Organization',
    organizationId: 'first',
  });
  const options = { ownerModel: 'Integration', integrationId: 'other' } as const;
  await expect(buildToken(options)).rejects.toThrow('matching Integration');
  await expect(buildToken(options, { integration })).rejects.toThrow('matching Integration');
});

test('source and target receive ancestor owner keys from their own parent even when both point to integrations', async () => {
  const { entity: sourceIntegration } = await buildIntegration({
    ownerModel: 'User',
    userId: 'person',
  });
  const { entity: targetIntegration } = await buildIntegration({
    ownerModel: 'Organization',
    organizationId: 'company',
  });
  const links = { sourceIntegration, targetIntegration };
  const { entity } = await buildInquiry({
    sourceModel: 'Integration',
    targetModel: 'Integration',
    ...links,
  });
  expect(entity).toMatchObject({
    sourceIntegrationId: sourceIntegration.id,
    sourceUserId: 'person',
    sourceOrganizationId: null,
    targetIntegrationId: targetIntegration.id,
    targetOrganizationId: 'company',
    targetUserId: null,
  });
});

test('an explicit ID selects the matching context parent alongside a direct relation on either side', async () => {
  const { entity: direct } = await buildIntegration({ ownerModel: 'User', userId: 'person' });
  const { entity: other } = await buildIntegration({
    ownerModel: 'Organization',
    organizationId: 'company',
  });
  const models = { sourceModel: 'Integration', targetModel: 'Integration' } as const;
  const forward = await buildInquiry(
    { ...models, sourceIntegration: direct, targetIntegrationId: other.id },
    { integration: other },
  );
  const implicit = await buildInquiry(
    { ...models, sourceIntegration: direct },
    { integration: other },
  );
  expect(implicit.entity).toMatchObject({
    sourceIntegrationId: direct.id,
    targetIntegrationId: other.id,
    targetOrganizationId: 'company',
  });
  const reverse = await buildInquiry(
    { ...models, targetIntegration: direct, sourceIntegrationId: other.id },
    { integration: other },
  );
  expect(forward.entity).toMatchObject({ sourceUserId: 'person', targetOrganizationId: 'company' });
  expect(reverse.entity).toMatchObject({ sourceOrganizationId: 'company', targetUserId: 'person' });
});

test('an empty integration ID cannot bypass the parent requirement', async () => {
  await expect(buildToken({ ownerModel: 'Integration', integrationId: '' })).rejects.toThrow(
    'Integration',
  );
});

test('built parents belong on the side that holds the foreign key', async () => {
  expectTypeOf<{ twoFactor: ModelOf<'TwoFactor'> }>().not.toMatchTypeOf<BuildOverrides<'User'>>();
  const { entity: project } = await buildProject({
    ownerModel: 'Organization',
    organizationId: 'company',
  });
  const { entity } = await buildInquiry({
    sourceModel: 'User',
    sourceUserId: 'person',
    targetModel: 'Project',
    targetProject: project,
  });
  expect(entity).toMatchObject({
    sourceUserId: 'person',
    targetProjectId: project.id,
    targetOrganizationId: 'company',
  });
});
