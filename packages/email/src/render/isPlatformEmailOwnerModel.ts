/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailOwnerModel } from '@template/db/generated/client/client';
import {
  PLATFORM_EMAIL_OWNER_MODELS,
  type PlatformEmailOwnerModel,
} from '@template/email/render/platformEmailOwnerModels';

export const isPlatformEmailOwnerModel = (
  ownerModel: EmailOwnerModel,
): ownerModel is PlatformEmailOwnerModel =>
  PLATFORM_EMAIL_OWNER_MODELS.some((platformOwnerModel) => platformOwnerModel === ownerModel);
