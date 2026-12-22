/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import { deadRuleReferences } from '@template/db';
import { DependentTemplateError } from '@template/email/errors/DependentTemplateError';
import { PREFLIGHT_CODE, type PreflightFinding } from '@template/email/preflight';
import {
  emailLensFor,
  fetchStoredLensAndBuildEmailLens,
} from '@template/email/registry/emailLensFor';
import { decomposeDraftFromOwnerCascade } from '@template/email/render/decomposeDraftFromOwnerCascade';
import type { RuleErrorSink } from '@template/email/render/evaluateTemplate';
import { makePendingComponentExpanders } from '@template/email/render/expandComponentTagsWithPending';
import { interpolate, type Variables } from '@template/email/render/interpolate';
import type { EmailOwnerRef } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';
import { validateDependents } from '@template/email/render/validateDependents';
import type { EmailLens } from '@template/email/rules/emailLens';
import { emptyRowFor } from '@template/email/rules/emptyRowFor';
import { contentReferenceScopes } from '@template/email/rules/ruleReferences';
import { assertValidConditions } from '@template/email/validations/validateConditions';
import type { RuleReference } from '@template/shared/rules';
import { referenceKey } from '@template/shared/rules';
import mjml2html from 'mjml';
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
  dependentFindings: PreflightFinding[];
};

const SAMPLE_VARIABLES: Variables = {
  recipient: { id: 'sample-recipient', name: 'Sample Recipient', email: 'recipient@example.com' },
  sender: { name: 'Your Team', email: 'hello@example.com' },
  data: {},
  system: { unsubscribeUrl: 'https://example.com/unsubscribe' },
};

const expandDraft = async (input: EmailDraftInput, owner: OwnerScope) => {
  const { mjml, pendingComponents } = await decomposeDraftFromOwnerCascade(input.mjml, owner);
  const pendingBySlug = new Map(
    pendingComponents.map((component) => [component.slug, { mjml: component.mjml }]),
  );
  const { expandPending, expandPrevious } = makePendingComponentExpanders(pendingBySlug, owner);
  const expandedMjml = await expandPending(mjml);
  const dependents = new Map<string, PreflightFinding>();
  if (pendingComponents.length) {
    try {
      await validateDependents(
        pendingComponents.map((component) => component.slug),
        input.slug ?? null,
        owner,
        fetchStoredLensAndBuildEmailLens,
        { expandPending, expandPrevious },
      );
    } catch (error) {
      if (!(error instanceof DependentTemplateError)) throw error;
      for (const { slug, issues } of error.dependents) {
        dependents.set(slug, {
          severity: 'error',
          code: PREFLIGHT_CODE.componentDependentInvalid,
          location: slug,
          message: `This component edit would break "${slug}". ${issues.map((issue) => issue.message).join(' ')}`,
        });
      }
    }
  }
  return { expandedMjml, dependentFindings: [...dependents.values()] };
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

  const { expandedMjml, dependentFindings } = await expandDraft(input, owner);
  const existingTargets = await fetchReferenceKeysExcludingDegradedSegments(
    await existingReferences(lens, expandedMjml, input.subject ?? ''),
  );
  const options = { locale: owner.locale, lens, existingTargets };
  const interpolatedMjml = interpolate(expandedMjml, variables, onRenderWarning, options);
  const subject = input.subject
    ? interpolate(input.subject, variables, onRenderWarning, options)
    : '';
  const { html } = await mjml2html(interpolatedMjml, { validationLevel: 'skip' });

  return {
    owner,
    lens,
    dependentFindings,
    expandedMjml,
    interpolatedMjml,
    subject,
    html,
    renderWarnings,
  };
};
