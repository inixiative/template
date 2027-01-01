/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { CommunicationKind, EmailOwnerModel } from '@template/db/generated/client/enums';
import { PREFLIGHT_CODE_SPECS } from '@template/email/preflight';
import { emailTemplateRegistry } from '@template/email/registry/emailTemplateRegistry';
import { SLUG_PATTERN } from '@template/email/render/blockTags';
import {
  CATEGORIZE,
  DATETIME,
  EACH,
  ELSE,
  ELSE_IF,
  END,
  END_EACH,
  IF,
  RESERVED_BINDING_NAMES,
  SCOPE_ROOTS,
  VALUE,
} from '@template/email/render/conditionParser';
import { EACH_MAX_DEPTH, EACH_MAX_ELEMENTS } from '@template/email/render/limits';
import { SYSTEM_TOKENS } from '@template/email/render/systemTokens';
import { defaultEmailLens, OPAQUE_SLOT } from '@template/email/rules/emailLens';
import { RAIL_PROVIDED_SYSTEM_FIELDS } from '@template/email/rules/railProvidedSystemFields';
import { lensFields } from '@template/shared/rules';
import { descriptionsBySchemaFieldPath } from '#/lib/jsonSchema/descriptionsBySchemaFieldPath';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateInfoRoute } from '#/modules/emailTemplate/routes/emailTemplateInfo';
import { emailTemplateInfoResponseSchema } from '#/modules/emailTemplate/schemas/emailTemplateInfoResponseSchema';

const guide = descriptionsBySchemaFieldPath(emailTemplateInfoResponseSchema);

const recipientFields =
  defaultEmailLens.recipient && defaultEmailLens.recipient !== OPAQUE_SLOT
    ? lensFields(defaultEmailLens.recipient)
    : [];

const types = {
  kinds: Object.values(CommunicationKind),
  ownerModels: Object.values(EmailOwnerModel),
  slugPattern: SLUG_PATTERN.source,
  slugs: Object.keys(emailTemplateRegistry),
  scopeRoots: [...SCOPE_ROOTS],
  systemTokens: [
    ...SYSTEM_TOKENS.map(({ name, kind }) => ({ name, kind, railProvided: false })),
    ...RAIL_PROVIDED_SYSTEM_FIELDS.map((name) => ({ name, kind: 'String', railProvided: true })),
  ],
  recipientFields,
  markup: {
    token: '{{path}}',
    datetime: `${DATETIME}path format="..." tz=UTC}}`,
    value: `${VALUE}{...} join=", "}}`,
    categorize: `${CATEGORIZE}{...} join=", "}}`,
    component: '{{#component:slug}}...{{/component:slug}}',
    slot: '{{#slot:name}}...{{/slot:name}}',
    slotDefault: '{{#slot:name:default}}...{{/slot:name:default}}',
    if: `${IF}{...}}}`,
    elseIf: `${ELSE_IF}{...}}}`,
    else: ELSE,
    endIf: END,
    each: `${EACH}path as=binding}}`,
    endEach: END_EACH,
    reservedBindingNames: [...RESERVED_BINDING_NAMES],
    eachMaxElements: EACH_MAX_ELEMENTS,
    eachMaxDepth: EACH_MAX_DEPTH,
  },
  preflight: {
    codes: PREFLIGHT_CODE_SPECS.map(({ code, defaultSeverity }) => ({ code, defaultSeverity })),
  },
};

export const emailTemplateInfoController = makeController(
  emailTemplateInfoRoute,
  async (_c, respond) => {
    const data = { guide, types };
    return respond.ok(data);
  },
);
