/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { Lens, LensNarrowing } from '@inixiative/json-rules';
import {
  createView,
  type Decoration,
  describeFieldPath,
  type FieldPathHop,
  lensScopeSurface,
  viewRoot,
} from '@inixiative/rules-builder';
import { SYSTEM_TOKENS } from '@template/email/render/systemTokens';
import { EMAIL_DATA_MODEL } from '@template/email/rules/emailRuleModels';
import { lowerCase, pick, upperFirst } from 'lodash-es';

export type EmailFieldLabel = {
  label: string;
  ownLabel: string;
  group: string;
};

export type EmailFieldLabelResolver = (path: string) => EmailFieldLabel | undefined;

type Via = { label: string; model: string };
type Row = { model: string; at: string };
type BareLabel = EmailFieldLabel & { vias: Via[]; rows: Row[] };

const SYSTEM_GROUP_LABEL = 'Email';

const humanizeField = (name: string): string => upperFirst(lowerCase(name));

const SYSTEM_TOKEN_LABELS = new Map<string, EmailFieldLabel>(
  SYSTEM_TOKENS.map(({ name }) => {
    const label = humanizeField(name);
    return [`system.${name}`, { label, ownLabel: label, group: SYSTEM_GROUP_LABEL }];
  }),
);

const isDataContainer = (hop: FieldPathHop): boolean =>
  hop.entry.kind === 'object' && hop.entry.type === EMAIL_DATA_MODEL;

const rowModel = (hop: FieldPathHop): string | undefined =>
  hop.entry.kind === 'object' && hop.entry.type !== EMAIL_DATA_MODEL ? hop.entry.type : undefined;

const leadWith = (via: string, label: string): string =>
  `${via} ${/^[A-Z][a-z]*\b/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label}`;

/**
 * Build a resolver for human-readable labels across every field an email lens offers, using
 * `@inixiative/rules-builder`'s `describeFieldPath` + `lensScopeSurface`.
 *
 * Decorated labels from `decoration.labels` (`paths` and `models`) win over humanized field names,
 * and compacted multi-hop spans stay unprefixed across the hops they absorb. When a relation-reached
 * field would collide with another offered field in its scope (or the same model is reached through
 * multiple paths within that scope), its label leads with the first differing relation label
 * (`"Organization name"`), while fields directly on their slot or loop item stay bare.
 */
export const makeEmailFieldLabelResolver = (
  lens: Lens | LensNarrowing,
  decoration?: Decoration,
): EmailFieldLabelResolver => {
  const root = viewRoot(createView(lens));
  const labelOf = ({ label, field }: FieldPathHop): string => label ?? humanizeField(field);

  const bareOf = (path: string, scopeDepth?: number): BareLabel | undefined => {
    const described = describeFieldPath(root, path, decoration?.labels);
    const last = described?.hops.at(-1);
    if (!described || !last || described.jsonSubPath.length) {
      const system = SYSTEM_TOKEN_LABELS.get(path);
      return system ? { ...system, vias: [], rows: [] } : undefined;
    }
    const { hops, spans } = described;
    const lastSpan = spans.at(-1);
    const label = lastSpan?.label ?? labelOf(last);
    const absorbed = lastSpan ? lastSpan.hops.length : 1;
    const rawSlotAt = hops.findIndex((hop) => !isDataContainer(hop));
    const slotAt = rawSlotAt !== -1 && rawSlotAt < hops.length - 1 ? rawSlotAt : 0;
    const slot = hops[slotAt];
    const viaStart = scopeDepth ?? slotAt + 1;
    const viaEnd = Math.max(viaStart, hops.length - absorbed);
    const rowStart = scopeDepth ? Math.max(0, scopeDepth - 1) : slotAt;
    const vias = hops.slice(viaStart, viaEnd).flatMap((hop): Via[] => {
      const model = rowModel(hop);
      return model ? [{ label: labelOf(hop), model }] : [];
    });
    let group = '';
    if (slot && slot !== last) {
      group = slot.field === 'system' ? (slot.label ?? SYSTEM_GROUP_LABEL) : labelOf(slot);
    }
    return {
      label,
      ownLabel: label,
      group,
      vias,
      rows: hops.slice(rowStart).flatMap((hop) => {
        const model = rowModel(hop);
        return model ? [{ model, at: hop.anchorPath }] : [];
      }),
    };
  };

  const isAmbiguous = (
    { label, vias }: BareLabel,
    labels: Map<string, number>,
    rows: Map<string, Set<string>>,
  ): boolean =>
    (labels.get(label) ?? 0) > 1 || vias.some((via) => (rows.get(via.model)?.size ?? 0) > 1);

  const sharedLead = (clash: BareLabel[]): number => {
    const [first, ...rest] = clash.map((bare) => bare.vias.map((via) => via.label));
    let shared = 0;
    while (
      first &&
      shared < first.length &&
      rest.every((labels) => labels[shared] === first[shared])
    ) {
      shared += 1;
    }
    return shared;
  };

  const ledBy = (bare: BareLabel, via: Via | undefined): string =>
    via ? leadWith(via.label, bare.ownLabel) : bare.ownLabel;

  const clashesOf = (
    names: Map<string, string>,
    keyOf = (_path: string, name: string) => name,
  ): string[][] => {
    const byName = new Map<string, string[]>();
    for (const [path, name] of names) {
      const key = keyOf(path, name);
      byName.set(key, [...(byName.get(key) ?? []), path]);
    }
    return [...byName.values()].filter((clash) => clash.length > 1);
  };

  const resolveScope = (paths: string[], scopeDepth?: number): Map<string, string> => {
    const bares = new Map<string, BareLabel>();
    const labels = new Map<string, number>();
    const rows = new Map<string, Set<string>>();
    for (const path of paths) {
      const bare = bareOf(path, scopeDepth);
      if (!bare) continue;
      bares.set(path, bare);
      labels.set(bare.label, (labels.get(bare.label) ?? 0) + 1);
      for (const row of bare.rows) {
        rows.set(row.model, (rows.get(row.model) ?? new Set()).add(row.at));
      }
    }
    const bareAt = (path: string): BareLabel => bares.get(path) as BareLabel;
    const names = new Map(
      [...bares].map(([path, bare]) => [
        path,
        isAmbiguous(bare, labels, rows) ? ledBy(bare, bare.vias[0]) : bare.ownLabel,
      ]),
    );
    let advanced = true;
    while (advanced) {
      advanced = false;
      for (const clash of clashesOf(names)) {
        const shared = sharedLead(clash.map(bareAt));
        for (const path of clash) {
          const via = bareAt(path).vias[shared];
          const next = via ? ledBy(bareAt(path), via) : undefined;
          if (next && next !== names.get(path)) {
            names.set(path, next);
            advanced = true;
          }
        }
      }
    }
    const suffixed = new Set<string>();
    const unsuffixed = (clashes: string[][]): string[] =>
      clashes.flat().filter((path) => bareAt(path).vias.length > 0 && !suffixed.has(path));
    const inGroup = (path: string, name: string): string => `${bareAt(path).group} · ${name}`;
    for (
      let pending = unsuffixed(clashesOf(names, inGroup));
      pending.length > 0;
      pending = unsuffixed(clashesOf(names, inGroup))
    ) {
      for (const path of pending) {
        suffixed.add(path);
        names.set(path, `${names.get(path)} (${path})`);
      }
    }
    return names;
  };

  let offered: Map<string, string> | undefined;
  const offeredOf = (): Map<string, string> => {
    if (offered) return offered;
    const names = new Map<string, string>();
    const visit = (at?: string) => {
      const scope = lensScopeSurface(lens, at ? { at } : {});
      const paths = scope.values.map(({ path }) => (at ? `${at}.${path}` : path));
      const scopePaths = at ? paths : [...new Set([...paths, ...SYSTEM_TOKEN_LABELS.keys()])];
      const scopeDepth = at ? at.split('.').length : undefined;
      for (const [path, name] of resolveScope(scopePaths, scopeDepth)) {
        names.set(path, name);
      }
      for (const loop of scope.loops) visit(loop.at);
    };
    visit();
    offered = names;
    return offered;
  };

  return (path) => {
    const bare = bareOf(path);
    if (!bare) return undefined;
    return {
      ...pick(bare, ['ownLabel', 'group']),
      label: offeredOf().get(path) ?? bare.label,
    };
  };
};
