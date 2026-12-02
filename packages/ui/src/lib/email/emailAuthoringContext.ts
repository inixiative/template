/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses none
 */
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type EmailAuthoringContext = AuthenticatedContext | { type: 'admin' };
