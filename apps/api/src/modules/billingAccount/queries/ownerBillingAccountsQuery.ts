/**
 * @atlas
 * @kind query
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:authz
 */
import type { Prisma } from '@template/db';
import type { ValidatedContext } from '#/lib/context/validatedRequestData';
import { fetchSubmodelAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { defaultOrderBy } from '#/modules/artifact/queries/ownerArtifactsQuery';

export const ownerBillingAccountsQuery = async (
  c: ValidatedContext<'query', { orderBy?: string[] }>,
) => ({
  where: (await fetchSubmodelAdmittedRecordsWhere(c)) as Prisma.BillingAccountWhereInput,
  orderBy: defaultOrderBy(c, [{ isDefault: 'desc' as const }, { createdAt: 'asc' as const }]),
});
