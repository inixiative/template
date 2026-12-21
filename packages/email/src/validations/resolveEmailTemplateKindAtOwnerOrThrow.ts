/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { CommunicationKind } from '@template/db/generated/client/enums';
import { EmailKindValidationError } from '@template/email/errors/EmailKindValidationError';
import { fetchTemplateInheritedThroughOwnerCascade } from '@template/email/render/fetchTemplateInheritedThroughOwnerCascade';
import { isPlatformEmailOwnerModel } from '@template/email/render/isPlatformEmailOwnerModel';
import type { EmailOwnerRef } from '@template/email/render/owner';

// A system email skips opt-outs and unsubscribe, so its kind is the platform's call: an override
// keeps the kind of the row it overrides, and a new email may not start as system.
export const resolveEmailTemplateKindAtOwnerOrThrow = async (
  owner: EmailOwnerRef,
  input: { slug: string; locale?: string; kind?: CommunicationKind },
): Promise<CommunicationKind> => {
  const inherited = await fetchTemplateInheritedThroughOwnerCascade(input.slug, {
    ...owner,
    locale: input.locale ?? 'en',
  });
  if (inherited && input.kind && input.kind !== inherited.kind) {
    throw new EmailKindValidationError(
      `This email overrides a ${inherited.kind} email, so it stays ${inherited.kind}.`,
    );
  }
  if (inherited) return inherited.kind;
  if (input.kind === 'system' && !isPlatformEmailOwnerModel(owner.ownerModel)) {
    throw new EmailKindValidationError('Only the platform starts a system email.');
  }
  return input.kind ?? CommunicationKind.activity;
};
