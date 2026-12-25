/**
 * @atlas
 * @kind validator
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:errors
 */
import type { BillingResource } from '@template/db/generated/client/client';
import { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import {
  type OwnerScopeBoundary,
  ownerContainmentViolation,
} from '@template/shared/utils/ownerContainmentViolation';
import { compact, uniq } from 'es-toolkit';
import { extractRelationId, type RelationConnectInput } from '#/hooks/shared/extractRelationId';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import type { BillingOwner } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { validateBillingOwnerAllowed } from '#/modules/billingAccount/validations/validateBillingOwnerAllowed';

const BOUNDARY_SELECT = { id: true, organizationId: true, spaceId: true, userId: true } as const;

export type BillingResourceCreateRow = Partial<BillingResource> & {
  billingAccount?: RelationConnectInput;
  resourceProject?: RelationConnectInput;
  resourceProjectIntegration?: RelationConnectInput;
};

const referencedIds = (row: BillingResourceCreateRow) => ({
  billingAccountId: extractRelationId(
    'BillingResource',
    row.billingAccountId,
    row.billingAccount,
    'billingAccountId',
  ),
  projectId: extractRelationId(
    'BillingResource',
    row.resourceProjectId,
    row.resourceProject,
    'resourceProjectId',
  ),
  projectIntegrationId: extractRelationId(
    'BillingResource',
    row.resourceProjectIntegrationId,
    row.resourceProjectIntegration,
    'resourceProjectIntegrationId',
  ),
});

const foundRow = <T>(model: string, rowsById: Record<string, T>, id = ''): T => {
  const row = rowsById[id];
  if (!row) throw makeError({ status: 422, message: `${model} ${id} not found` });
  return row;
};

/** An account may pay only for what sits inside its owner, and only while the settings allow that owner. */
export const validateBillingResourceOwner = async (
  rows: readonly BillingResourceCreateRow[],
): Promise<void> => {
  const references = rows.map(referencedIds);
  const [billingAccountsById, projectIntegrationsById] = await Promise.all([
    fetchRowsById<BillingOwner & { id: string }>(
      'BillingAccount',
      uniq(compact(references.map((ids) => ids.billingAccountId))),
      { ...BOUNDARY_SELECT, ownerModel: true },
    ),
    fetchRowsById<{ id: string; projectId: string }>(
      'ProjectIntegration',
      uniq(compact(references.map((ids) => ids.projectIntegrationId))),
      { id: true, projectId: true },
    ),
  ]);
  const projectsById = await fetchRowsById<OwnerScopeBoundary & { id: string }>(
    'Project',
    uniq([
      ...compact(references.map((ids) => ids.projectId)),
      ...Object.values(projectIntegrationsById).map(({ projectId }) => projectId),
    ]),
    BOUNDARY_SELECT,
  );

  const boundaryOf = (
    row: BillingResourceCreateRow,
    { projectId, projectIntegrationId }: ReturnType<typeof referencedIds>,
  ): OwnerScopeBoundary => {
    if (row.resourceModel === BillingResourceResourceModel.Project)
      return foundRow('Project', projectsById, projectId);
    if (row.resourceModel === BillingResourceResourceModel.ProjectIntegration) {
      const projectIntegration = foundRow(
        'ProjectIntegration',
        projectIntegrationsById,
        projectIntegrationId,
      );
      return foundRow('Project', projectsById, projectIntegration.projectId);
    }
    return {
      organizationId: row.resourceOrganizationId ?? null,
      spaceId: row.resourceSpaceId ?? null,
      userId: row.resourceUserId ?? null,
    };
  };

  for (const [index, ids] of references.entries()) {
    const billingAccount = foundRow('BillingAccount', billingAccountsById, ids.billingAccountId);
    const violation = ownerContainmentViolation(
      { label: 'Resource', boundary: boundaryOf(rows[index], ids) },
      { label: 'BillingAccount', boundary: billingAccount },
    );
    if (violation) throw makeError({ status: 422, message: violation });
    await validateBillingOwnerAllowed(billingAccount);
  }
};
