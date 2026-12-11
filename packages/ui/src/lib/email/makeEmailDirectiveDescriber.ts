/**
 * @atlas
 * @kind constructor
 * @partOf feature:email
 * @uses feature:email
 */
import type { Lens, LensNarrowing } from '@inixiative/json-rules';
import { lensScopeSurface } from '@inixiative/rules-builder';
import { EACH, IF, parseIfBlock } from '@template/email/render/authoring';
import { type EmailFieldLabels, fieldLabel } from '@template/ui/lib/email/fieldLabel';
import { summarizeDirectiveContent } from '@template/ui/lib/email/summarizeDirectiveContent';
import { UNDESCRIBED_CONDITION } from '@template/ui/lib/email/undescribedCondition';
import { lowerCase } from 'lodash-es';

export type EmailDirectiveDescription = {
  content: string;
  condition: string;
  isDescribed: boolean;
};

export type EmailDirectiveDescriber = (raw: string) => EmailDirectiveDescription;

const SCOPE_SUBJECTS: Record<string, string> = { recipient: 'the recipient', sender: 'the sender' };

type LeafRule = { field: string; operator: string; value?: unknown };
type OwnedField = { subject: string; label: string };

const asLeafRule = (rule: unknown): LeafRule | null => {
  if (!rule || typeof rule !== 'object') return null;
  const { field, operator, value } = rule as Record<string, unknown>;
  return typeof field === 'string' && typeof operator === 'string'
    ? { field, operator, value }
    : null;
};

const scopeSubject = (at: string): string | null => {
  if (SCOPE_SUBJECTS[at]) return SCOPE_SUBJECTS[at];
  return at.startsWith('data.') ? `the ${fieldLabel(at).toLowerCase()}` : null;
};

const ownedFieldOf = (lens: Lens | LensNarrowing, field: string): OwnedField | null => {
  const segments = field.split('.');
  for (let cut = segments.length - 1; cut > 0; cut -= 1) {
    const at = segments.slice(0, cut).join('.');
    const subject = scopeSubject(at);
    if (!subject) continue;
    const own = lensScopeSurface(lens, { at }).values.find(
      (option) => option.path === option.field && `${at}.${option.path}` === field,
    );
    if (!own) continue;
    const label =
      own.label.toLowerCase() === own.field.toLowerCase() ? lowerCase(own.field) : own.label;
    return { subject, label: label.toLowerCase() };
  }
  return null;
};

const describeLeaf = (leaf: LeafRule, { subject, label }: OwnedField): string | null => {
  const hasValue =
    typeof leaf.value === 'string' ||
    typeof leaf.value === 'number' ||
    typeof leaf.value === 'boolean';
  if (leaf.operator === 'notEmpty') {
    return `Only when ${subject} has ${/^[aeiou]/.test(label) ? 'an' : 'a'} ${label}`;
  }
  if (leaf.operator === 'isEmpty') return `Only when ${subject} has no ${label}`;
  if (!hasValue) return null;
  if (leaf.operator === 'equals') return `Only when ${subject}’s ${label} is ${String(leaf.value)}`;
  if (leaf.operator === 'notEquals') {
    return `Only when ${subject}’s ${label} is not ${String(leaf.value)}`;
  }
  return null;
};

const REPEATED_LIST: EmailDirectiveDescription = {
  content: 'A repeated list',
  condition: 'Repeats for each item. The list is in the code (View code).',
  isDescribed: false,
};

const UNREADABLE_CONDITION: EmailDirectiveDescription = {
  content: 'A conditional part',
  condition: UNDESCRIBED_CONDITION,
  isDescribed: false,
};

export const makeEmailDirectiveDescriber = (
  lens: Lens | LensNarrowing | null,
  labels?: EmailFieldLabels,
): EmailDirectiveDescriber => {
  const owners = new Map<string, OwnedField | null>();
  const ownerOf = (field: string) => {
    if (!lens) return null;
    if (!owners.has(field)) owners.set(field, ownedFieldOf(lens, field));
    const owner = owners.get(field);
    const label = labels?.get(field);
    if (owner && label) return { ...owner, label: label.toLowerCase() };
    return owner ?? null;
  };

  return (raw) => {
    if (raw.startsWith(EACH)) return REPEATED_LIST;
    const block = raw.startsWith(IF) ? parseIfBlock(raw, 0) : null;
    const [first, ...rest] = block?.branches ?? [];
    if (!first) return UNREADABLE_CONDITION;

    const leaf = rest.length === 0 ? asLeafRule(first.rule) : null;
    const owned = leaf ? ownerOf(leaf.field) : null;
    const condition = leaf && owned ? describeLeaf(leaf, owned) : null;
    return {
      content: summarizeDirectiveContent(first.body, labels),
      condition: condition ?? UNDESCRIBED_CONDITION,
      isDescribed: condition !== null,
    };
  };
};
