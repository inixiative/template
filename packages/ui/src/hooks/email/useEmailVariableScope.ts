/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses feature:email
 */
import type { Lens, LensNarrowing } from '@inixiative/json-rules';
import {
  composeNarrowed,
  type Decoration,
  type LensLoopOption,
  type LensValueOption,
  lensScopeSurface,
  type RuleBuilderSource,
} from '@inixiative/rules-builder';
import {
  type EmailFieldLabel,
  makeEmailFieldLabelResolver,
} from '@template/email/rules/makeEmailFieldLabelResolver';
import type { EmailSourceEditorHandle } from '@template/ui/lib/email/emailSourceEditorHandle';
import { fieldLabel } from '@template/ui/lib/email/fieldLabel';
import { loopBindingFor } from '@template/ui/lib/email/loopBindingFor';
import { wrapInEaches } from '@template/ui/lib/email/wrapInEaches';
import { useCallback, useMemo, useState } from 'react';

export type EmailScopeFrame = { eachPath: string; binding: string; loop: LensLoopOption };

export type EmailVariableRow =
  | { type: 'value'; path: string; snippet: string; value: LensValueOption }
  | { type: 'loop'; path: string; loop: LensLoopOption };

export const useEmailVariableScope = (
  source: RuleBuilderSource | undefined,
  enclosingBindings: readonly string[] = [],
  decoration?: Decoration,
) => {
  const lens = useMemo<Lens | LensNarrowing | undefined>(
    () => (source ? composeNarrowed(source) : undefined),
    [source],
  );
  const [navigation, setNavigation] = useState<{ lens: typeof lens; frames: EmailScopeFrame[] }>({
    lens,
    frames: [],
  });
  const invalid =
    navigation.lens !== lens ||
    navigation.frames.some((frame) => enclosingBindings.includes(frame.binding));
  const frames = useMemo(() => (invalid ? [] : navigation.frames), [navigation, invalid]);
  const setFrames = useCallback(
    (update: (frames: EmailScopeFrame[]) => EmailScopeFrame[]) =>
      setNavigation((current) => ({
        lens,
        frames: update(current.lens === lens && !invalid ? current.frames : []),
      })),
    [lens, invalid],
  );

  const resolveFieldLabel = useMemo(
    () => (lens ? makeEmailFieldLabelResolver(lens, decoration) : undefined),
    [lens, decoration],
  );

  const rows = useMemo<EmailVariableRow[]>(() => {
    if (!lens) return [];
    const frame = frames.at(-1);
    const scope = lensScopeSurface(lens, {
      at: frame?.loop.at,
      labels: decoration?.labels,
    });
    const prefix = frame ? `${frame.binding}.` : '';
    const loops = scope.loops.map<EmailVariableRow>((loop) => ({
      type: 'loop',
      path: `${prefix}${loop.path}`,
      loop,
    }));
    const values = scope.values.map<EmailVariableRow>((value) => {
      const path = `${prefix}${value.path}`;
      return { type: 'value', path, snippet: wrapInEaches(frames, `{{${path}}}`), value };
    });
    return [...loops, ...values];
  }, [lens, frames, decoration?.labels]);

  const enter = useCallback(
    (loop: LensLoopOption) => {
      setFrames((current) => {
        const frame = current.at(-1);
        const taken = new Set([...current.map((entry) => entry.binding), ...enclosingBindings]);
        const eachPath = frame ? `${frame.binding}.${loop.path}` : loop.path;
        return [
          ...current,
          { eachPath, binding: loopBindingFor(loop.path.split('.').at(-1) ?? '', taken), loop },
        ];
      });
    },
    [enclosingBindings, setFrames],
  );

  const leave = useCallback(() => setFrames((current) => current.slice(0, -1)), [setFrames]);
  const reset = useCallback(() => setFrames(() => []), [setFrames]);

  const fieldLabels = useMemo(() => {
    const result = new Map<string, EmailFieldLabel>();
    if (!resolveFieldLabel) return result;
    const parent = frames.at(-1)?.loop.at;
    for (const row of rows) {
      const option = row.type === 'value' ? row.value : row.loop;
      const absolutePath = parent ? `${parent}.${option.path}` : option.path;
      const resolved = resolveFieldLabel(absolutePath);
      if (resolved) result.set(row.path, resolved);
    }
    return result;
  }, [resolveFieldLabel, rows, frames]);

  const labels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const resolved of fieldLabels.values()) {
      counts.set(resolved.label, (counts.get(resolved.label) ?? 0) + 1);
    }
    const result = new Map<string, string>();
    for (const [path, resolved] of fieldLabels) {
      const collides = (counts.get(resolved.label) ?? 0) > 1 && resolved.group;
      const display = collides
        ? `${resolved.group} ${/^[A-Z][a-z]*\b/.test(resolved.label) ? resolved.label.charAt(0).toLowerCase() + resolved.label.slice(1) : resolved.label}`
        : resolved.label;
      result.set(path, display);
    }
    return result;
  }, [fieldLabels]);

  const search = (query: string) => {
    const term = query.trim().toLowerCase();
    return rows.filter(({ path }) => {
      const resolved = fieldLabels.get(path);
      const grouped = resolved?.group ? `${resolved.group} ${resolved.label}` : undefined;
      return [fieldLabel(path, labels), resolved?.label, grouped, path].some((text) =>
        text?.toLowerCase().includes(term),
      );
    });
  };

  const insert = (editor: EmailSourceEditorHandle, row: EmailVariableRow) => {
    if (row.type !== 'value' || !rows.includes(row)) return false;
    const { from, to, insertAt } = editor.currentSelection();
    const start = from === to ? insertAt : from;
    editor.replaceRange(start, from === to ? start : to, row.snippet);
    return true;
  };

  return { lens, frames, rows, labels, fieldLabels, search, insert, enter, leave, reset };
};
