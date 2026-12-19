/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import { buildIntegration, buildIntegrationFamily } from '@template/db/test';
import type {
  MeReadManyIntegrationFamiliesResponse,
  MeReadManyIntegrationsResponse,
} from '@template/sdk';

type Family = MeReadManyIntegrationFamiliesResponse['data'][number];
type Integration = MeReadManyIntegrationsResponse['data'][number];
type Owner = Pick<Integration, 'ownerModel'> &
  Partial<Pick<Integration, 'organizationId' | 'spaceId' | 'userId'>>;
const emptyOwner = { userId: null, organizationId: null, spaceId: null };

export const buildIntegrationFamilySummary = async (
  input: Owner & Pick<Family, 'key'> & Partial<Pick<Family, 'name'>>,
): Promise<Family> => {
  const { entity } = await buildIntegrationFamily({ ...emptyOwner, ...input });
  return entity.__serialize();
};

export const buildIntegrationSummary = async (
  input: Owner &
    Pick<Integration, 'name'> &
    Partial<Pick<Integration, 'provider' | 'integrationFamilyId'>>,
): Promise<Integration> => {
  const { entity } = await buildIntegration({
    ...emptyOwner,
    provider: null,
    full: false,
    ...input,
    integrationFamilyId: input.integrationFamilyId ?? null,
  });
  return { ...entity.__serialize(), targetEntitlements: [] };
};
