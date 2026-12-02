/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses none
 */
import type { PlatformEmailOwnerModel } from '@template/email/render/platformEmailOwnerModels';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type EmailAuthoringContext =
  | AuthenticatedContext
  | { type: 'admin'; ownerModel: PlatformEmailOwnerModel };
