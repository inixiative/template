/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import { deadRuleReferences } from '@template/db';
import { type PreflightResult, runPreflight } from '@template/email/preflight';
import { decompose } from '@template/email/render/decompose';
import type { RuleErrorSink } from '@template/email/render/evaluateTemplate';
import { expandComponentTagsWithFetcher } from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { interpolate, type Variables } from '@template/email/render/interpolate';
import type { EmailOwnerRef } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';
import { collectConditionFieldPaths } from '@template/email/rules/collectHydrationPaths';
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

export type EmailTemplatePreflightInput = Partial<EmailOwnerRef> & {
  mjml: string;
  subject?: string;
  slug?: string;
  locale?: string;
};

export type EmailTemplatePreflightResult = PreflightResult & { renderWarnings: string[] };

const SAMPLE_VARIABLES: Variables = {
  recipient: { id: 'sample-recipient', name: 'Sample Recipient', email: 'recipient@example.com' },
  sender: { name: 'Your Team', email: 'hello@example.com' },
  data: {},
  system: { unsubscribeUrl: 'https://example.com/unsubscribe' },
};

const expandDraft = (mjml: string, ctx: OwnerScope): Promise<string> => {
  const { mjml: bareRefMjml, writes } = decompose(mjml, () => undefined);
  const drafted = new Map(writes.map((write) => [write.slug, write.mjml]));
  return expandComponentTagsWithFetcher(bareRefMjml, async (slugs) => {
    const missing = slugs.filter((slug) => !drafted.has(slug));
    const persisted = missing.length ? await fetchComponentsThroughOwnerCascade(missing, ctx) : {};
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

export const emailTemplatePreflight = async (
  input: EmailTemplatePreflightInput,
): Promise<EmailTemplatePreflightResult> => {
  const locale = input.locale ?? 'en';
  const ctx: OwnerScope = {
    ownerModel: input.ownerModel ?? 'default',
    organizationId: input.organizationId,
    spaceId: input.spaceId,
    userId: input.userId,
    locale,
  };

  const lens = input.slug
    ? await fetchStoredLensAndBuildEmailLens(input.slug, ctx)
    : emailLensFor(undefined, ctx);
  assertValidConditions(input.mjml, { lens });
  if (input.subject) assertValidConditions(input.subject, { isSubject: true, lens });
  const variables = sampleVariables(lens);

  const renderWarnings: string[] = [];
  const onRenderWarning: RuleErrorSink = (issue) => {
    if (issue.kind !== 'token') renderWarnings.push(issue.detail);
  };

  const expandedMjml = await expandDraft(input.mjml, ctx);
  const existingTargets = await fetchReferenceKeysExcludingDegradedSegments(
    await existingReferences(lens, expandedMjml, input.subject ?? ''),
  );
  const options = { locale, lens, existingTargets };
  const interpolatedMjml = interpolate(expandedMjml, variables, onRenderWarning, options);
  const subject = input.subject
    ? interpolate(input.subject, variables, onRenderWarning, options)
    : '';
  const { html } = await mjml2html(interpolatedMjml, { validationLevel: 'skip' });

  const result = await runPreflight({
    mjml: expandedMjml,
    subject,
    html,
    fieldPaths: collectConditionFieldPaths(`${expandedMjml}\n${input.subject ?? ''}`),
    renderWarnings,
    lens,
    tokenUnresolvedSeverity: input.slug ? 'error' : 'warning',
  });

  return { ...result, renderWarnings };
};
