/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses none
 */
import {
  type LensLoopOption,
  type LensValueOption,
  lensScopeSurface,
  type RuleBuilderSource,
  resolve,
} from '@inixiative/rules-builder';
import { kebabCase } from 'es-toolkit';
import { useCallback, useMemo, useState } from 'react';

export type EmailScopeFrame = { eachPath: string; binding: string; loop: LensLoopOption };

export type EmailVariableRow =
  | { type: 'value'; path: string; snippet: string; value: LensValueOption }
  | { type: 'loop'; path: string; loop: LensLoopOption };

const bindingFor = (loop: LensLoopOption, taken: ReadonlySet<string>): string => {
  const base = kebabCase(loop.path.split('.').at(-1) ?? 'item') || 'item';
  let candidate = base;
  for (let n = 2; taken.has(candidate); n++) candidate = `${base}-${n}`;
  return candidate;
};

const wrapInEaches = (frames: EmailScopeFrame[], inner: string): string =>
  frames.reduceRight(
    (body, frame) => `{{#each ${frame.eachPath} as=${frame.binding}}}${body}{{/each}}`,
    inner,
  );

export const useEmailVariableScope = (
  source: RuleBuilderSource | undefined,
  enclosingBindings: readonly string[] = [],
) => {
  const view = useMemo(() => source && resolve(source), [source]);
  const lens = view?.lens;
  const [navigation, setNavigation] = useState<{
    source: typeof source;
    frames: EmailScopeFrame[];
  }>({ source, frames: [] });
  const invalid =
    navigation.source !== source ||
    navigation.frames.some((frame) => enclosingBindings.includes(frame.binding));
  const frames = invalid ? [] : navigation.frames;
  if (invalid && navigation.frames.length) setNavigation({ source, frames });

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
    const values = scope.values.flatMap<EmailVariableRow>((value) => {
      const path = `${prefix}${value.path}`;
      if (!path.includes('.')) return [];
      return { type: 'value', path, snippet: wrapInEaches(frames, `{{${path}}}`), value };
    });
    return [...loops, ...values];
  }, [lens, frames]);

  const enter = useCallback(
    (loop: LensLoopOption) => {
      setNavigation(({ frames: current }) => {
        const frame = current.at(-1);
        const taken = new Set([...current.map((entry) => entry.binding), ...enclosingBindings]);
        const eachPath = frame ? `${frame.binding}.${loop.path}` : loop.path;
        return {
          source,
          frames: [...current, { eachPath, binding: bindingFor(loop, taken), loop }],
        };
      });
    },
    [source, enclosingBindings],
  );

  const leave = useCallback(
    () => setNavigation((current) => ({ ...current, frames: current.frames.slice(0, -1) })),
    [],
  );
  const reset = useCallback(() => setNavigation({ source, frames: [] }), [source]);

  return { lens, view, frames, rows, enter, leave, reset };
};
