/**
 * @atlas
 * @kind constructor
 * @constructs inquiryResourcePermissionFromParties
 * @partOf primitive:authz
 * @uses none
 */
import { Operator } from '@inixiative/json-rules';
import type { InquiryType } from '@template/db/generated/client/enums';
import type { PolymorphicPartyOf } from '@template/db/registries/falsePolymorphism';
import {
  INQUIRY_READ_LEVELS,
  INQUIRY_TYPES,
  type InquiryPartyModel,
  type InquiryPartySpec,
  type InquiryTypeParties,
  type PartyLevel,
} from '@template/permissions/rebac/inquiryTypes';
import { isNull, rowIsThereAnd } from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';

export type InquiryParty = PolymorphicPartyOf<'Inquiry'>;
type Verb = 'send' | 'resolve';

const isType = (type: InquiryType): ActionRule => ({
  rule: { field: 'type', operator: Operator.equals, value: type },
});

const isPartyModel = (party: InquiryParty, model: InquiryPartyModel): ActionRule => ({
  rule: { field: `${party}Model`, operator: Operator.equals, value: model },
});

// The party's relation on the inquiry is named for its party role and model: sourceOrganization,
// targetUser, sourceSpaceUser. An action is asked on it; a rule is used as written.
const levelRule = (rel: string, level: PartyLevel): ActionRule =>
  typeof level === 'string' ? { rel, action: level } : level;

// The party's grant for one verb, gated on the inquiry naming that party model on that party axis.
// `admin`, and a party that does not declare the verb, grant nothing: only a superadmin passes.
export const inquiryPartyRule = (
  party: InquiryParty,
  spec: InquiryPartySpec,
  verb: Verb,
): ActionRule | null => {
  if (spec.model === 'admin') return null;
  const level = (spec as Partial<Record<Verb, PartyLevel>>)[verb];
  if (!level) return null;
  return { all: [isPartyModel(party, spec.model), levelRule(`${party}${spec.model}`, level)] };
};

const partyRules = (
  party: InquiryParty,
  specs: readonly InquiryPartySpec[],
  verb: Verb,
): ActionRule[] => specs.flatMap((spec) => inquiryPartyRule(party, spec, verb) ?? []);

const perType = (
  types: Record<InquiryType, InquiryTypeParties>,
  rulesFor: (parties: InquiryTypeParties) => ActionRule[],
): ActionRule => ({
  any: (Object.entries(types) as [InquiryType, InquiryTypeParties][]).map(([type, parties]) => ({
    all: [isType(type), { any: rulesFor(parties) }],
  })),
});

// why: the kind arm is what a grant's stand-in can pass; the empty keys also admit what the party's own integrations, tokens and projects hold
const rulesGrantingRead = (party: InquiryParty, model: InquiryPartyModel): ActionRule[] => {
  const level = INQUIRY_READ_LEVELS[model];
  if (!level) return [];
  const rel: ActionRule = { rel: `${party}${model}`, action: level.action };
  if (!level.clear.length) return [rel];
  const partyKeysAreEmpty = rowIsThereAnd(
    'id',
    ...level.clear.map((key) => isNull(`${party}${key}`)),
  );
  return [{ all: [{ any: [isPartyModel(party, model), partyKeysAreEmpty] }, rel] }];
};

// db:Inquiry, built from the party declarations: send is a source party's level for that type,
// resolve a target party's. Read is party-wide (INQUIRY_READ_LEVELS).
export const inquiryResourcePermissionFromParties = (
  types: Record<InquiryType, InquiryTypeParties>,
): ResourcePermission => ({
  actions: {
    send: perType(types, ({ sources }) => partyRules('source', sources, 'send')),
    resolve: perType(types, ({ targets }) => partyRules('target', targets, 'resolve')),
    read: {
      any: (['source', 'target'] as const).flatMap((party) =>
        (Object.keys(INQUIRY_READ_LEVELS) as InquiryPartyModel[]).flatMap((model) =>
          rulesGrantingRead(party, model),
        ),
      ),
    },
  },
});

export const inquiryResourcePermission = inquiryResourcePermissionFromParties(INQUIRY_TYPES);
