/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { expandComponentTagsWithFetcher } from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import type { OwnerScope } from '@template/email/render/types';

export type EmailTemplateComponentResolution = {
  componentResolutions: Record<string, string>;
  failures: EmailRenderError[];
  composed: string;
};

export const fetchComponentResolutionOfTemplate = async (
  mjml: string,
  scope: OwnerScope,
  excludedComponentId?: string,
): Promise<EmailTemplateComponentResolution> => {
  const componentIdBySlug = new Map<string, string>();
  const componentResolutions: Record<string, string> = {};
  const failures: EmailRenderError[] = [];

  const composed = await expandComponentTagsWithFetcher(
    mjml,
    async (slugs) => {
      const components = await fetchComponentsThroughOwnerCascade(slugs, scope, {
        excludeComponentId: excludedComponentId,
      });
      for (const slug of slugs) {
        const resolved = components[slug];
        if (resolved) componentIdBySlug.set(slug, resolved.id);
      }
      return components;
    },
    {
      onComponentRendered: (slug) => {
        const id = componentIdBySlug.get(slug);
        if (id) componentResolutions[slug] = id;
      },
      onRenderFailure: (error) => {
        failures.push(error);
      },
    },
  );

  return { componentResolutions, failures, composed };
};
