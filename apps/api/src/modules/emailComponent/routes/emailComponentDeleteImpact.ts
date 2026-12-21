/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates, primitive:authz
 */
import { readRoute } from '#/lib/routeTemplates';
import { emailComponentDeleteImpactResponseSchema } from '#/modules/emailComponent/schemas/emailComponentDeleteImpact.schema';
import { Modules } from '#/modules/modules';

export const emailComponentDeleteImpactRoute = readRoute({
  model: Modules.emailComponent,
  action: 'deleteImpact',
  permission: 'manage',
  responseSchema: emailComponentDeleteImpactResponseSchema,
  description:
    'Pre-delete impact for this component: counts templates that would fall back cleanly (`fallbackTemplateCount`) versus degrade with missing components or broken unsubscribe (`degradedTemplateCount`).',
});
