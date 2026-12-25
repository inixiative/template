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
import { foundRow } from '#/hooks/shared/foundRow';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { OWNER_BOUNDARY_SELECT, type OwnerBoundaryRow } from '#/hooks/shared/ownerBoundary';
import { makeError } from '#/lib/errors';
import type { BillingOwner } from '#/modules/billingAccount/lib/billingOwnerWhere';
import { validateBillingOwnerAllowed } from '#/modules/billingAccount/validations/validateBillingOwnerAllowed';

/** An account may pay only for what sits inside its owner, and only while the settings allow that owner. */
export const validateBillingResourceOwner = async (
  rows: readonly Partial<BillingResource>[],
): Promise<void> => {
  const [billingAccountsById, projectIntegrationsById] = await Promise.all([
    fetchRowsById<BillingOwner & { id: string }>(
      'BillingAccount',
      uniq(compact(rows.map(({ billingAccountId }) => billingAccountId))),
      { ...OWNER_BOUNDARY_SELECT, ownerModel: true },
    ),
    fetchRowsById<{ id: string; projectId: string }>(
      'ProjectIntegration',
      uniq(compact(rows.map(({ resourceProjectIntegrationId }) => resourceProjectIntegrationId))),
      { id: true, projectId: true },
    ),
  ]);
  const projectsById = await fetchRowsById<OwnerBoundaryRow>(
    'Project',
    uniq([
      ...compact(rows.map(({ resourceProjectId }) => resourceProjectId)),
      ...Object.values(projectIntegrationsById).map(({ projectId }) => projectId),
    ]),
    OWNER_BOUNDARY_SELECT,
  );

  const boundaryOf = (row: Partial<BillingResource>): OwnerScopeBoundary => {
    if (row.resourceModel === BillingResourceResourceModel.Project)
      return foundRow('Project', projectsById, row.resourceProjectId);
    if (row.resourceModel === BillingResourceResourceModel.ProjectIntegration) {
      const { projectId } = foundRow(
        'ProjectIntegration',
        projectIntegrationsById,
        row.resourceProjectIntegrationId,
      );
      return foundRow('Project', projectsById, projectId);
    }
    return {
      organizationId: row.resourceOrganizationId ?? null,
      spaceId: row.resourceSpaceId ?? null,
      userId: row.resourceUserId ?? null,
    };
  };

  for (const row of rows) {
    const billingAccount = foundRow('BillingAccount', billingAccountsById, row.billingAccountId);
    const violation = ownerContainmentViolation(
      { label: 'Resource', boundary: boundaryOf(row) },
      { label: 'BillingAccount', boundary: billingAccount },
    );
    if (violation) throw makeError({ status: 422, message: violation });
    await validateBillingOwnerAllowed(billingAccount);
  }
};
