/**
 * @atlas
 * @kind registry
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  type Condition,
  clampLens,
  type LensNarrowing,
  type ModelNarrowing,
} from '@inixiative/json-rules';
import { lensFor } from '@template/db/lens';
import type { Sender } from '@template/email/registry/sender';
import { lensFromFieldTypes, OPAQUE_SLOT, type SlotLens } from '@template/email/rules';
import type { RuleLens } from '@template/shared/rules';

export type RecipientTarget = { where: Condition };

export type RenderIssuePolicy = 'platform' | 'fail' | 'degrade';

export type RenderSpec = {
  onIssue?: RenderIssuePolicy;
  substitute?: string;
};

export type EmailEntry = {
  entity: LensNarrowing;
  sender: Sender;
  recipients: RecipientTarget;
  cc?: RecipientTarget;
  bcc?: RecipientTarget;
  data: RuleLens;
  render?: RenderSpec;
};

export const narrowSlotLensToRowsMatching = (
  slot: SlotLens | undefined,
  where: Condition,
): LensNarrowing => {
  if (!slot || slot === OPAQUE_SLOT) throw new Error('Email slot lens is not a model lens');
  return clampLens(slot, { root: { where } });
};

const user: ModelNarrowing = { picks: ['id', 'name', 'email'] };

const userEntity: LensNarrowing = {
  parent: lensFor('User'),
  root: { where: { field: 'id', operator: 'equals', bind: 'userId' }, ...user },
};

const userData: LensNarrowing = { parent: lensFor('User'), root: user };

const inquiryInvite: ModelNarrowing = {
  picks: ['id', 'content', 'sourceOrganizationId', 'targetUserId'],
  relations: { sourceOrganization: { picks: ['name'] } },
};

const userRecipient = (bind: string): RecipientTarget => ({
  where: { field: 'id', operator: 'equals', bind },
});

const assertSubstitutes = (entries: Record<string, EmailEntry>): Record<string, EmailEntry> => {
  for (const [slug, entry] of Object.entries(entries)) {
    const substitute = entry.render?.substitute;
    if (substitute === undefined) continue;
    if (substitute === slug)
      throw new Error(`Email registry: "${slug}" names itself as its substitute`);
    const target = entries[substitute];
    if (!target)
      throw new Error(`Email registry: "${slug}" names an unregistered substitute "${substitute}"`);
    if (target.render?.substitute !== undefined) {
      throw new Error(
        `Email registry: substitute "${substitute}" of "${slug}" may not itself declare a substitute`,
      );
    }
  }
  // why: a slug is user input; a null prototype keeps `constructor` and friends unregistered.
  return Object.assign(Object.create(null), entries);
};

export const emailTemplateRegistry: Record<string, EmailEntry> = assertSubstitutes({
  'inquiry-invite-organization-user': {
    entity: {
      parent: lensFor('Inquiry'),
      root: { where: { field: 'id', operator: 'equals', bind: 'inquiryId' }, ...inquiryInvite },
    },
    data: { parent: lensFor('Inquiry'), root: inquiryInvite },
    sender: { type: 'Organization', organizationId: 'sourceOrganizationId' },
    recipients: userRecipient('targetUserId'),
  },

  welcome: {
    entity: userEntity,
    data: userData,
    sender: { type: 'platform' },
    recipients: userRecipient('id'),
  },

  'email-verification': {
    entity: userEntity,
    sender: { type: 'platform' },
    recipients: userRecipient('id'),
    data: lensFromFieldTypes({ verificationUrl: 'String' }),
  },

  'password-reset': {
    entity: userEntity,
    sender: { type: 'platform' },
    recipients: userRecipient('id'),
    data: lensFromFieldTypes({ passwordResetUrl: 'String' }),
  },

  'account-setup': {
    entity: userEntity,
    sender: { type: 'platform' },
    recipients: userRecipient('id'),
    data: lensFromFieldTypes({ passwordResetUrl: 'String' }),
  },
});

export const renderPolicyFor = (
  slug: string,
): Required<Pick<RenderSpec, 'onIssue'>> & Pick<RenderSpec, 'substitute'> => ({
  onIssue: emailTemplateRegistry[slug]?.render?.onIssue ?? 'platform',
  substitute: emailTemplateRegistry[slug]?.render?.substitute,
});
