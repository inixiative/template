/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { CommunicationKind, EmailOwnerModel } from '@template/db/generated/client/enums';
import { infoResponseSchema } from '#/lib/jsonSchema/infoResponseSchema';

export const emailTemplateInfoResponseSchema = infoResponseSchema(
  z
    .object({
      kinds: z
        .nativeEnum(CommunicationKind)
        .array()
        .describe(
          'Allowed `CommunicationKind` values. Non-system kinds require an unconditional `{{system.unsubscribeUrl}}` link.',
        ),
      ownerModels: z
        .nativeEnum(EmailOwnerModel)
        .array()
        .describe(
          'Polymorphic `EmailOwnerModel` tiers. `default` rows are readable by authenticated actors and inherited by tenants; `admin` rows are platform-internal.',
        ),
      slugPattern: z
        .string()
        .describe('Regular expression every template and component slug must match.'),
      slugs: z
        .array(z.string())
        .describe(
          'Registered product template slugs. Pass any slug to the authenticated `GET` lens route (`meReadLensEmailTemplate`, `organizationReadLensEmailTemplate`, `spaceReadLensEmailTemplate`, or `adminEmailTemplateReadLens`) for its narrowed lens and owner-scoped `sourceValues`.',
        ),
      scopeRoots: z
        .array(z.string())
        .describe('Top-level scope roots addressable in tokens and conditions.'),
      systemTokens: z
        .array(
          z.object({
            name: z.string().describe('Token name under `system.*`.'),
            kind: z.string().describe('Scalar type of the token.'),
            railProvided: z
              .boolean()
              .describe('True when injected by the delivery rail (such as `unsubscribeUrl`).'),
          }),
        )
        .describe('Built-in `{{system.*}}` tokens available in templates.'),
      recipientFields: z
        .array(
          z.object({
            path: z.string().describe('Dotted path from `recipient`.'),
            model: z.string().describe('Model the field lives on.'),
            kind: z.string().describe('Field kind, or `relation`.'),
            type: z.string().describe('Prisma scalar, enum, or related model name.'),
            isList: z.boolean().describe('Whether the field is a to-many relation or list column.'),
            values: z.array(z.string()).describe('Allowed values when the field is an enum.'),
            sourced: z
              .boolean()
              .describe(
                'Takes an ID of a row the authoring owner can name (fetch live options via the owner-scoped `GET` lens route).',
              ),
          }),
        )
        .describe(
          'Default `recipient` (`User`) fields exposed when a slug does not declare a custom narrowing on its `default`-tier row. Fetch per-slug narrowed fields and owner-scoped `sourceValues` from the authenticated `GET` lens route.',
        ),
      markup: z
        .object({
          token: z.string().describe('Value interpolation syntax.'),
          datetime: z.string().describe('Formatted date/time token syntax.'),
          value: z.string().describe('Evaluated json-rules value expression token syntax.'),
          categorize: z.string().describe('Evaluated json-rules categorization token syntax.'),
          component: z.string().describe('Reusable component reference with optional inline body.'),
          slot: z.string().describe('Named slot override inside a component reference.'),
          slotDefault: z.string().describe('Default fallback content for a named slot.'),
          if: z.string().describe('Opening conditional block marker evaluated with json-rules.'),
          elseIf: z.string().describe('Additional conditional branch marker.'),
          else: z.string().describe('Fallback conditional branch marker.'),
          endIf: z.string().describe('Closing conditional block marker.'),
          each: z
            .string()
            .describe('Opening list iteration marker (supports optional `filter={...}` rule).'),
          endEach: z.string().describe('Closing list iteration marker.'),
          reservedBindingNames: z
            .array(z.string())
            .describe('Identifiers disallowed as `{{#each ... as=binding}}` loop binding names.'),
          eachMaxElements: z.number().describe('Maximum elements rendered per `{{#each}}` loop.'),
          eachMaxDepth: z.number().describe('Maximum nesting depth for `{{#each}}` loops.'),
        })
        .describe('Template markup syntax and loop limits recognized in MJML and subjects.'),
      preflight: z
        .object({
          codes: z
            .array(
              z.object({
                code: z.string().describe('Machine-readable finding code.'),
                defaultSeverity: z
                  .enum(['error', 'warning'])
                  .describe(
                    'Default severity (some checks escalate based on template `kind` or `slug`).',
                  ),
              }),
            )
            .describe('All preflight finding codes emitted by preview and save validation.'),
        })
        .describe('Preflight checks executed on preview and before save.'),
    })
    .describe('Static grammar, defaults, and preflight metadata for email templates.'),
).openapi('EmailTemplateInfo');
