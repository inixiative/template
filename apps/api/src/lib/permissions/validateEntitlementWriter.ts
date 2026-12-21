/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type HydratedRecord, hydrate } from '@template/db';
import type { Permix } from '@template/permissions';
import type { EntitlementChanges } from '#/lib/permissions/changeEntitlements';
import { validateDelegateRole } from '#/lib/permissions/validateDelegateRole';
import type { RequestableHolderModel } from '#/modules/inquiry/services/changeEntitlements';
import { validateIntegrationRole } from '#/modules/integration/validations/validateIntegrationRole';
import { validateTokenWrite } from '#/modules/token/validations/validateTokenWrite';

type Holder = Record<string, unknown>;
type Changes = Required<{ [K in keyof EntitlementChanges]: unknown[] }>;

const validateTokenWriter = async (writer: Permix, token: Holder, { add }: Changes) => {
  if (!add.length) return;
  await validateTokenWrite(writer, token);
  validateDelegateRole(await hydrate('token', token as HydratedRecord));
};

const holderWriters: Record<
  RequestableHolderModel,
  (writer: Permix, holder: Holder, changes: Changes) => Promise<unknown>
> = {
  Token: validateTokenWriter,
  Integration: (writer, integration) => validateIntegrationRole(writer, integration),
};

/** Whether this writer may add to a token's or change an integration's entitlements; the `changeEntitlements` service then checks each added entry. Removing from a token takes `delete` on it, at its route or as the inquiry's `resolve` level. */
export const validateEntitlementWriter = async (
  writer: Permix,
  model: RequestableHolderModel,
  holder: Holder,
  { add = [], remove = [] }: EntitlementChanges,
): Promise<void> => {
  await holderWriters[model](writer, holder, { add, remove });
};
