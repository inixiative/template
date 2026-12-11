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
  decorationSurfaceOptions,
  type LensLoopOption,
  type LensValueOption,
  lensScopeSurface,
  type RuleBuilderSource,
} from '@inixiative/rules-builder';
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

  const rows = useMemo<EmailVariableRow[]>(() => {
    if (!lens) return [];
    const frame = frames.at(-1);
    const scope = lensScopeSurface(lens, { at: frame?.loop.at });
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
  }, [lens, frames]);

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

  const labels = useMemo(() => {
    const result = new Map<string, string>();
    const names = decorationSurfaceOptions(decoration)?.labels;
    const parent = frames.at(-1)?.loop.at;
    for (const row of rows) {
      const option = row.type === 'value' ? row.value : row.loop;
      const absolutePath = parent ? `${parent}.${option.path}` : option.path;
      const label = names?.[absolutePath];
      if (label) result.set(row.path, label);
    }
    return result;
  }, [decoration, rows, frames]);

  const search = (query: string) => {
    const term = query.trim().toLowerCase();
    return rows.filter(({ path }) =>
      [fieldLabel(path, labels), path].some((text) => text.toLowerCase().includes(term)),
    );
  };

  const insert = (editor: EmailSourceEditorHandle, row: EmailVariableRow) => {
    if (row.type !== 'value' || !rows.includes(row)) return false;
    const { from, to, insertAt } = editor.currentSelection();
    const start = from === to ? insertAt : from;
    editor.replaceRange(start, from === to ? start : to, row.snippet);
    return true;
  };

  return { lens, frames, rows, labels, search, insert, enter, leave, reset };
};
