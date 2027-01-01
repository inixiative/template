/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  createLens,
  type FieldMapEntry,
  type LensNarrowing,
  type ModelNarrowing,
} from '@inixiative/json-rules';
import {
  EMAIL_MAP_NAME,
  EMAIL_SURFACE_ROOT,
  type EmailLens,
  type EmailSurface,
  emailSurface,
  OPAQUE_SLOT,
  slotOf,
  splitRoot,
} from '@template/email/rules/emailLens';
import type { BindingChain } from '@template/email/rules/resolveBindingPath';

const baseSurfaceCache = new WeakMap<EmailLens, EmailSurface>();
const boundSurfaceCache = new WeakMap<EmailLens, WeakMap<BindingChain, LensNarrowing>>();

const cachedEmailSurface = (lens: EmailLens): EmailSurface => {
  const existing = baseSurfaceCache.get(lens);
  if (existing) return existing;
  const built = emailSurface(lens);
  baseSurfaceCache.set(lens, built);
  return built;
};

const toOneRelation = (model: string, relationName: string): FieldMapEntry => ({
  kind: 'object',
  type: model,
  isList: false,
  relationName,
  fromFields: [],
  toFields: [],
});

const resolveBindingTarget = (
  surface: EmailSurface,
  path: string,
): { field: FieldMapEntry; node?: ModelNarrowing } | null => {
  const map = surface.maps[EMAIL_MAP_NAME];
  if (!map) return null;
  const segments = path.split('.');
  let currentModel: string = EMAIL_SURFACE_ROOT;
  let currentNode: ModelNarrowing | undefined = surface.narrowing.root;
  let terminalField: FieldMapEntry | undefined;

  for (const segment of segments) {
    const entry = map.models[currentModel]?.fields[segment];
    if (!entry) return null;
    terminalField = entry;
    if ((entry.kind === 'object' || entry.kind === 'bridge') && entry.type) {
      currentModel = entry.type;
      currentNode = currentNode?.relations?.[segment];
    } else {
      currentNode = undefined;
    }
  }
  return terminalField ? { field: terminalField, node: currentNode } : null;
};

export const emailExpressionSurface = (lens: EmailLens, bindings?: BindingChain): LensNarrowing => {
  const surface = cachedEmailSurface(lens);
  if (!bindings?.size) return { parent: surface, ...surface.narrowing };

  let byBindings = boundSurfaceCache.get(lens);
  const cached = byBindings?.get(bindings);
  if (cached) return cached;

  const map = surface.maps[EMAIL_MAP_NAME];
  if (!map) return { parent: surface, ...surface.narrowing };

  const rootFields: Record<string, FieldMapEntry> = {
    ...(map.models[EMAIL_SURFACE_ROOT]?.fields ?? {}),
  };
  const relations: Record<string, ModelNarrowing> = {
    ...(surface.narrowing.root?.relations ?? {}),
  };

  for (const [bindingName, targetPath] of bindings) {
    if (targetPath === undefined) {
      rootFields[bindingName] = { kind: 'scalar', type: 'Int', isRequired: true };
      continue;
    }
    const { root } = splitRoot(targetPath);
    if (slotOf(lens, root) === OPAQUE_SLOT) {
      rootFields[bindingName] = { kind: 'scalar', type: 'Json' };
      continue;
    }
    const resolved = resolveBindingTarget(surface, targetPath);
    if (!resolved) continue;
    const { field, node } = resolved;
    if ((field.kind === 'object' || field.kind === 'bridge') && field.type) {
      rootFields[bindingName] = toOneRelation(field.type, `Email_${bindingName}`);
      relations[bindingName] = node ?? {};
    } else if (field.kind === 'scalar' || field.kind === 'enum') {
      rootFields[bindingName] = { ...field, isList: false, isRequired: true };
    }
  }

  const base = createLens({
    maps: {
      [EMAIL_MAP_NAME]: {
        models: { ...map.models, [EMAIL_SURFACE_ROOT]: { fields: rootFields } },
        enums: map.enums,
      },
    },
    mapName: EMAIL_MAP_NAME,
    model: EMAIL_SURFACE_ROOT,
  });
  const built: LensNarrowing = { parent: base, root: { relations } };
  if (!byBindings) {
    byBindings = new WeakMap();
    boundSurfaceCache.set(lens, byBindings);
  }
  byBindings.set(bindings, built);
  return built;
};
