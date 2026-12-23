/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import { lensVisit } from '@inixiative/json-rules';
import { lensFor } from '@template/db/lens';
import { emailTemplateRegistry } from '@template/email/registry/emailTemplateRegistry';
import type { Sender } from '@template/email/registry/sender';
import { senderLensOwner } from '@template/email/registry/senderLensOwner';
import { fetchLensThroughOwnerCascade } from '@template/email/render/fetchTemplateThroughOwnerCascade';
import { type EmailOwnerRef, emailLensOwnerOf } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';
import {
  defaultRecipientNarrowing,
  type EmailLens,
  OPAQUE_SLOT,
  parseSlotLenses,
  scopeEmailLens,
} from '@template/email/rules';
import type { RuleLens } from '@template/shared/rules';

const senderLens = (sender: Sender): RuleLens | null =>
  sender.type === 'platform' || sender.type === 'admin' ? null : lensFor(sender.type);

export const emailLensFor = (
  slug: string | undefined,
  owner: EmailOwnerRef,
  stored?: unknown,
  sender?: Sender,
): EmailLens => {
  const entry = slug ? emailTemplateRegistry[slug] : undefined;
  const scope = emailLensOwnerOf(owner);
  const memberships = (sender && senderLensOwner(sender)) ?? scope;
  const lensSender = entry ? entry.sender : sender;
  const lens = scopeEmailLens(
    {
      sender: lensSender ? senderLens(lensSender) : undefined,
      data: entry?.data,
      narrowing: parseSlotLenses(stored),
      recipientDefault: defaultRecipientNarrowing(memberships),
    },
    scope,
    memberships,
  );
  if (
    lens.recipient &&
    lens.recipient !== OPAQUE_SLOT &&
    !lensVisit(lens.recipient, '')?.fields.email
  )
    throw new Error('The recipient lens must keep `email`: delivery addresses the recipient by it');
  return lens;
};

export const fetchStoredLensAndBuildEmailLens = async (
  slug: string,
  owner: OwnerScope,
): Promise<EmailLens> => emailLensFor(slug, owner, await fetchLensThroughOwnerCascade(slug, owner));
