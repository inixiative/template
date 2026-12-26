/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses primitive:shared
 */
import { z } from '@hono/zod-openapi';
import { type FieldMapEntry, getLensRoot, isEqualValue, lensVisit } from '@inixiative/json-rules';
import type { OwnerScope } from '@template/email/render/types';
import {
  type EmailLens,
  narrowVariables,
  OPAQUE_SLOT,
  slotOf,
} from '@template/email/rules/emailLens';
import type { RuleLens } from '@template/shared/rules';
import { hasUnsafePathSegment } from '@template/shared/utils/hasUnsafePathSegment';
import { isPlainObject } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import type { EmailPreviewSampleData } from '#/modules/emailTemplate/schemas/emailPreviewSampleData.schema';

const invalid = () =>
  makeError({
    status: 422,
    message: 'Sample data must match the fields and types available for this email.',
  });

const checkJson = (value: unknown): void => {
  if (value === null || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (hasUnsafePathSegment(key)) throw invalid();
    checkJson(child);
  }
};

const scalar = {
  String: z.string(),
  Boolean: z.boolean(),
  Int: z.int(),
  Float: z.number(),
  Decimal: z.union([z.number(), z.string().regex(/^[+-]?\d+(\.\d+)?$/)]),
  BigInt: z.union([z.int(), z.string().regex(/^-?\d+$/)]),
  DateTime: z.iso.datetime({ offset: true }),
  Bytes: z.base64(),
  Json: z.json(),
};

const checkValue = (
  lens: RuleLens,
  path: string,
  field: FieldMapEntry,
  value: unknown,
  mapName: string,
): void => {
  if (field.kind === 'object' || field.kind === 'bridge') {
    checkRow(lens, path, value);
    return;
  }
  const choices =
    field.values ??
    (field.kind === 'enum' ? getLensRoot(lens).maps[mapName]?.enums?.[field.type] : undefined);
  if (choices && (typeof value !== 'string' || !choices.includes(value))) throw invalid();
  if (field.kind === 'enum') {
    if (!choices) throw invalid();
    return;
  }
  if (!scalar[field.type].safeParse(value).success) throw invalid();
  if (field.type === 'Json') checkJson(value);
};

const checkRow = (lens: RuleLens, at: string, row: unknown): void => {
  const visit = lensVisit(lens, at);
  if (!visit || !isPlainObject(row)) throw invalid();
  for (const [key, value] of Object.entries(row)) {
    if (!Object.hasOwn(visit.fields, key)) throw invalid();
    const field = visit.fields[key];
    const path = at ? `${at}.${key}` : key;
    if (value === null && field.isRequired === false && !field.isList) continue;
    if (!field.isList) {
      checkValue(lens, path, field, value, visit.mapName);
      continue;
    }
    if (!Array.isArray(value)) throw invalid();
    for (const item of value) checkValue(lens, path, field, item, visit.mapName);
  }
};

export const validateEmailPreviewSampleData = (
  lens: EmailLens,
  sample: EmailPreviewSampleData,
  owner: OwnerScope,
) => {
  for (const [root, row] of Object.entries(sample)) {
    const slot = slotOf(lens, root);
    if (!slot || root === 'system' || !isPlainObject(row)) throw invalid();
    if (slot === OPAQUE_SLOT) {
      checkJson(row);
      continue;
    }
    checkRow(slot, '', row);
  }
  const recipient = sample.recipient;
  const { organizationId, spaceId, ownerModel } = owner;
  const key = ownerModel === 'Space' ? 'spaceUsers' : 'organizationUsers';
  const rows = recipient?.[key];
  if (
    !organizationId ||
    !Array.isArray(rows) ||
    (ownerModel !== 'Space' && ownerModel !== 'Organization')
  ) {
    if (!isEqualValue(narrowVariables(lens, sample), sample)) throw invalid();
    return sample;
  }
  const memberships = rows.map((row: Record<string, unknown>) => {
    if (!spaceId || ownerModel !== 'Space') return row;
    const space = isPlainObject(row.space) ? row.space : {};
    if (Object.hasOwn(space, 'id') && space.id !== spaceId) throw invalid();
    return { ...row, space: { ...space, id: spaceId } };
  });
  const scoped = {
    ...sample,
    recipient: { ...recipient, [key]: memberships.map((row) => ({ ...row, organizationId })) },
  };
  const expected = { ...sample, recipient: { ...recipient, [key]: memberships } };
  if (!isEqualValue(narrowVariables(lens, scoped), expected)) throw invalid();
  return scoped;
};
