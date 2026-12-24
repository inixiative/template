/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses none
 */
import type {
  EmailComponent,
  EmailOwnerModel,
  EmailTemplate,
} from '@template/db/generated/client/client';

import type { EmailRenderError } from '@template/email/errors/EmailRenderError';

export type RenderObserver = {
  onComponentRendered?: (slug: string) => void;
  onRenderFailure?: (error: EmailRenderError) => void;
};

export type OwnerScope = {
  ownerModel: EmailOwnerModel;
  organizationId?: string | null;
  spaceId?: string | null;
  userId?: string | null;
  locale: string;
};

export const EmailModels = {
  EmailComponent: 'EmailComponent',
  EmailTemplate: 'EmailTemplate',
} as const;

export type EmailModel = keyof typeof EmailModels;

export type EmailModelType = {
  EmailComponent: EmailComponent;
  EmailTemplate: EmailTemplate;
};
