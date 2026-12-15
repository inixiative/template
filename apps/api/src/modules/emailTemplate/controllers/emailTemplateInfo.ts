/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { CommunicationKind, EmailOwnerModel } from '@template/db/generated/client/enums';
import { SLUG_PATTERN } from '@template/email/render/blockTags';
import { SCOPE_ROOTS } from '@template/email/render/conditionParser';
import { SYSTEM_TOKENS } from '@template/email/render/systemTokens';
import { defaultEmailLens, OPAQUE_SLOT } from '@template/email/rules/emailLens';
import { lensFields } from '@template/shared/rules';
import { descriptionsBySchemaFieldPath } from '#/lib/jsonSchema/descriptionsBySchemaFieldPath';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateInfoRoute } from '#/modules/emailTemplate/routes/emailTemplateInfo';
import { emailTemplateInfoResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateInfoResponseSchema';

const guide = descriptionsBySchemaFieldPath(emailTemplateInfoResponseSchema);

const defaultRecipientFields =
  defaultEmailLens.recipient && defaultEmailLens.recipient !== OPAQUE_SLOT
    ? lensFields(defaultEmailLens.recipient)
    : [];

export const emailTemplateInfoController = makeController(
  emailTemplateInfoRoute,
  async (_c, respond) =>
    respond.ok({
      guide,
      types: {
        kinds: Object.values(CommunicationKind),
        ownerModels: Object.values(EmailOwnerModel),
        slugPattern: SLUG_PATTERN.source,
        slotRoots: [...SCOPE_ROOTS],
        systemTokens: SYSTEM_TOKENS.map(({ name, kind }) => ({
          name,
          kind,
        })),
        defaultRecipientFields,
        markup: {
          token: '{{path}}',
          component: '{{#component:slug}}...{{/component:slug}}',
          slot: '{{#slot:name}}...{{/slot:name}}',
          condition: '{{#if rule={...}}}...{{else}}...{{/if}}',
          loop: '{{#each path as=binding}}...{{/each}}',
        },
        dynamicLens: {
          description:
            'Each template slug may declare a narrowed lens on its default-tier row, and sourced dropdown options (tags, segments, spaces, organizations) are scoped to the authoring owner. Call the owner-scoped GET lens route with ?slug=<slug>&locale=<locale>.',
          endpoints: [
            'GET /api/v1/me/emailTemplate/lens?slug={slug}&locale={locale}',
            'GET /api/v1/organization/{id}/emailTemplate/lens?slug={slug}&locale={locale}',
            'GET /api/v1/space/{id}/emailTemplate/lens?slug={slug}&locale={locale}',
            'GET /api/admin/emailTemplate/lens?slug={slug}&locale={locale}&ownerModel={ownerModel}',
          ],
        },
      },
    }),
);
