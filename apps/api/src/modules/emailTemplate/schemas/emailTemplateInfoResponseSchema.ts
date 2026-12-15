/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { infoResponseSchema } from '#/lib/jsonSchema/infoResponseSchema';

export const emailTemplateInfoResponseSchema = infoResponseSchema(
  z
    .object({
      kinds: z
        .array(z.string())
        .describe(
          'Allowed `CommunicationKind` values. Non-system kinds require an unconditional `{{system.unsubscribeUrl}}` link.',
        ),
      ownerModels: z
        .array(z.string())
        .describe(
          'Polymorphic `EmailOwnerModel` tiers. `default` rows are readable by all authenticated actors and inherited by tenants; `admin` rows are platform-internal.',
        ),
      slugPattern: z
        .string()
        .describe('Regular expression every template and component slug must match.'),
      slotRoots: z
        .array(z.string())
        .describe(
          'Top-level scope roots addressable in tokens and conditions: `recipient`, `sender`, `data`, and `system`.',
        ),
      systemTokens: z
        .array(
          z.object({
            name: z.string().describe('Token name under `system.*`.'),
            kind: z.string().describe('Scalar type of the token.'),
          }),
        )
        .describe('Built-in `{{system.*}}` tokens always available in every template.'),
      defaultRecipientFields: z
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
              .describe('Takes an ID of a row the authoring owner can name (see `dynamicLens`).'),
          }),
        )
        .describe(
          'Default `recipient` (`User`) fields exposed when a slug does not declare a custom narrowing on its `default`-tier row.',
        ),
      markup: z
        .object({
          token: z.string().describe('Value interpolation syntax.'),
          component: z.string().describe('Reusable component reference with optional inline body.'),
          slot: z.string().describe('Named slot override or `:default` fill inside a component.'),
          condition: z
            .string()
            .describe('Conditional block evaluated with `@inixiative/json-rules`.'),
          loop: z.string().describe('List iteration block with optional `filter={...}` rule.'),
        })
        .describe('Template markup markers recognized inside MJML and subjects.'),
      dynamicLens: z
        .object({
          description: z
            .string()
            .describe(
              'Why per-slug lenses and dropdown `sourceValues` are fetched dynamically per owner.',
            ),
          endpoints: z
            .array(z.string())
            .describe(
              'Authenticated `GET` endpoints returning `{ source, sourceValues, decoration }` for a `{ slug, locale }` at an owner.',
            ),
        })
        .describe('Where to fetch the live per-slug lens and owner-scoped dropdown values.'),
    })
    .describe('Static grammar and defaults for email templates and reusable components.'),
).openapi('EmailTemplateInfo');
