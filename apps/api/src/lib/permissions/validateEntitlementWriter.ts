/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type HydratedRecord, hydrate } from '@template/db';
import { type Permix, TokenAction } from '@template/permissions';
import { check } from '@template/permissions/rebac';
import { makeError } from '#/lib/errors';
import type { EntitlementChanges } from '#/lib/permissions/changeEntitlements';
import { validateDelegateRole } from '#/lib/permissions/validateDelegateRole';
import type { RequestableHolderModel } from '#/modules/inquiry/services/changeEntitlements';
import { validateIntegrationRole } from '#/modules/integration/validations/validateIntegrationRole';
import { validateTokenWrite } from '#/modules/token/validations/validateTokenWrite';

type Holder = Record<string, unknown>;
type Changes = Required<{ [K in keyof EntitlementChanges]: unknown[] }>;

const validateTokenWriter = async (writer: Permix, token: Holder, { add, remove }: Changes) => {
  const row = await hydrate('token', token as HydratedRecord);
  if (add.length) {
    await validateTokenWrite(writer, token);
    validateDelegateRole(row);
  }
  if (remove.length && !check(writer, 'token', row, TokenAction.delete))
    throw makeError({ status: 403, message: 'Access denied' });
};

const holderWriters: Record<
  RequestableHolderModel,
  (writer: Permix, holder: Holder, changes: Changes) => Promise<unknown>
> = {
  Token: validateTokenWriter,
  Integration: (writer, integration) => validateIntegrationRole(writer, integration),
};

/** Whether this writer may change a token's or an integration's entitlements; the `changeEntitlements` service then checks each added entry. */
export const validateEntitlementWriter = async (
  writer: Permix,
  model: RequestableHolderModel,
  holder: Holder,
  { add = [], remove = [] }: EntitlementChanges,
): Promise<void> => {
  await holderWriters[model](writer, holder, { add, remove });
};
