/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import { deadRuleReferences } from '@template/db';
import { decompose } from '@template/email/render/decompose';
import type { RuleErrorSink } from '@template/email/render/evaluateTemplate';
import { expandComponentTagsWithFetcher } from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { interpolate, type Variables } from '@template/email/render/interpolate';
import type { EmailOwnerRef } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';
import type { EmailLens } from '@template/email/rules/emailLens';
import { emptyRowFor } from '@template/email/rules/emptyRowFor';
import { contentReferenceScopes } from '@template/email/rules/ruleReferences';
import { assertValidConditions } from '@template/email/validations/validateConditions';
import type { RuleReference } from '@template/shared/rules';
import { referenceKey } from '@template/shared/rules';
import { keyBy, mapValues } from 'lodash-es';
import mjml2html from 'mjml';
import { emailLensFor, fetchStoredLensAndBuildEmailLens } from '#/lib/email/emailLensFor';
import { fetchReferenceKeysExcludingDegradedSegments } from '#/lib/email/fetchReferenceKeysExcludingDegradedSegments';

export type EmailDraftInput = Partial<EmailOwnerRef> & {
  mjml: string;
  subject?: string;
  slug?: string;
  locale?: string;
};

export type RenderedEmailDraft = {
  owner: OwnerScope;
  lens: EmailLens;
  expandedMjml: string;
  interpolatedMjml: string;
  subject: string;
  html: string;
  renderWarnings: string[];
};

export const SAMPLE_VARIABLES: Variables = {
  recipient: { id: 'sample-recipient', name: 'Sample Recipient', email: 'recipient@example.com' },
  sender: { name: 'Your Team', email: 'hello@example.com' },
  data: {},
  system: { unsubscribeUrl: 'https://example.com/unsubscribe' },
};

const expandDraft = (mjml: string, owner: OwnerScope): Promise<string> => {
  const { mjml: bareRefMjml, writes } = decompose(mjml, () => undefined);
  const drafted = new Map(writes.map((write) => [write.slug, write.mjml]));
  return expandComponentTagsWithFetcher(bareRefMjml, async (slugs) => {
    const missing = slugs.filter((slug) => !drafted.has(slug));
    const persisted = missing.length
      ? await fetchComponentsThroughOwnerCascade(missing, owner)
      : {};
    return mapValues(keyBy(slugs), (slug) => {
      const draft = drafted.get(slug);
      return draft === undefined ? persisted[slug] : { mjml: draft };
    });
  });
};

const existingReferences = async (
  lens: EmailLens,
  ...contents: string[]
): Promise<RuleReference[]> => {
  const scopes = contentReferenceScopes(lens, ...contents);
  const dead = new Set((await deadRuleReferences(scopes)).map(referenceKey));
  return scopes
    .flatMap((scope) => scope.references)
    .filter((reference) => !dead.has(referenceKey(reference)));
};

const sampleVariables = (lens: EmailLens): Variables => ({
  ...SAMPLE_VARIABLES,
  recipient: { ...emptyRowFor(lens.recipient), ...SAMPLE_VARIABLES.recipient },
  sender: { ...emptyRowFor(lens.sender), ...SAMPLE_VARIABLES.sender },
});

export const renderEmailDraft = async (input: EmailDraftInput): Promise<RenderedEmailDraft> => {
  const owner: OwnerScope = {
    ownerModel: input.ownerModel ?? 'default',
    organizationId: input.organizationId,
    spaceId: input.spaceId,
    userId: input.userId,
    locale: input.locale ?? 'en',
  };

  const lens = input.slug
    ? await fetchStoredLensAndBuildEmailLens(input.slug, owner)
    : emailLensFor(undefined, owner);
  assertValidConditions(input.mjml, { lens });
  if (input.subject) assertValidConditions(input.subject, { isSubject: true, lens });
  const variables = sampleVariables(lens);

  const renderWarnings: string[] = [];
  const onRenderWarning: RuleErrorSink = (issue) => {
    if (issue.kind !== 'token') renderWarnings.push(issue.detail);
  };

  const expandedMjml = await expandDraft(input.mjml, owner);
  const existingTargets = await fetchReferenceKeysExcludingDegradedSegments(
    await existingReferences(lens, expandedMjml, input.subject ?? ''),
  );
  const options = { locale: owner.locale, lens, existingTargets };
  const interpolatedMjml = interpolate(expandedMjml, variables, onRenderWarning, options);
  const subject = input.subject
    ? interpolate(input.subject, variables, onRenderWarning, options)
    : '';
  const { html } = await mjml2html(interpolatedMjml, { validationLevel: 'skip' });

  return { owner, lens, expandedMjml, interpolatedMjml, subject, html, renderWarnings };
};
