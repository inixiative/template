/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { CommunicationKind } from '@template/db/generated/client/client';
import { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { expandComponentTagsFromOwnerCascade } from '@template/email/render/expandComponentTags';
import { fetchComponentResolutionOfTemplate } from '@template/email/render/fetchComponentResolutionOfTemplate';
import { fetchExistingTargetsOfComposedTemplate } from '@template/email/render/fetchExistingTargetsOfComposedTemplate';
import {
  fetchComponentThroughOwnerCascade,
  fetchTemplateLens,
  fetchTemplateThroughOwnerCascade,
} from '@template/email/render/fetchTemplateThroughOwnerCascade';
import { ownerScopeOfRow } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';
import type { RuleReference } from '@template/shared/rules';
import { uniq } from 'es-toolkit';

export type ComposeTemplateResult = {
  id: string;
  emailTemplateAuditLogId: string | null;
  mjml: string;
  subject: string;
  kind: CommunicationKind;
  owner: OwnerScope;
  lens: unknown;
  componentResolutions: Record<string, string>;
  existingTargets: RuleReference[];
};

export type ComposeComponentResult = {
  mjml: string;
};

export const composeTemplate = async (
  slug: string,
  ctx: OwnerScope,
): Promise<ComposeTemplateResult> => {
  const template = await fetchTemplateThroughOwnerCascade(slug, ctx);
  if (!template) throw new EmailRenderError(slug, 'template_missing');

  const {
    composed: mjml,
    componentResolutions,
    failures,
  } = await fetchComponentResolutionOfTemplate(template.mjml, ctx);
  if (failures[0]) throw failures[0];
  const existingTargets = await fetchExistingTargetsOfComposedTemplate(
    template.id,
    uniq(Object.values(componentResolutions)),
  );

  return {
    id: template.id,
    emailTemplateAuditLogId: template.auditLogs[0]?.id ?? null,
    mjml,
    subject: template.subject,
    kind: template.kind,
    owner: ownerScopeOfRow(template),
    lens: await fetchTemplateLens(slug, template),
    componentResolutions,
    existingTargets,
  };
};

export const composeComponent = async (
  slug: string,
  ctx: OwnerScope,
): Promise<ComposeComponentResult> => {
  const component = await fetchComponentThroughOwnerCascade(slug, ctx);
  if (!component) throw new EmailRenderError(slug, 'component_missing');

  const mjml = await expandComponentTagsFromOwnerCascade(component.mjml, ctx);

  return { mjml };
};
