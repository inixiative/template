/**
 * @atlas
 * @kind constant
 * @partOf feature:email
 * @uses none
 */
import type { EmailOwnerModel } from '@template/db/generated/client/client';

export const PLATFORM_EMAIL_OWNER_MODELS = [
  'default',
  'admin',
] as const satisfies readonly EmailOwnerModel[];

export type PlatformEmailOwnerModel = (typeof PLATFORM_EMAIL_OWNER_MODELS)[number];
