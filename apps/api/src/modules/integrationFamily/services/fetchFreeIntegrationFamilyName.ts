/**
 * @atlas
 * @kind query
 * @partOf feature:integrations
 * @uses infrastructure:prisma
 */
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import { db } from '@template/db';
import type { IntegrationFamily } from '@template/db/generated/client/client';

type IntegrationFamilyOwner = Pick<IntegrationFamily, 'key' | 'ownerModel'> &
  Partial<Pick<IntegrationFamily, 'userId' | 'organizationId' | 'spaceId'>>;

export const fetchFreeIntegrationFamilyName = async ({
  key,
  ...owner
}: IntegrationFamilyOwner): Promise<string> => {
  const base = integrationFamilyDefinition(key)?.name ?? key;
  const taken = new Set(
    (
      await db.integrationFamily.findMany({
        where: { ...owner, name: { startsWith: base } },
        select: { name: true },
      })
    ).map(({ name }) => name),
  );
  let name = base;
  for (let suffix = 2; taken.has(name); suffix++) name = `${base} ${suffix}`;
  return name;
};
