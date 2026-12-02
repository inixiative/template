/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses feature:email
 */
import type { Lens, LensNarrowing } from '@inixiative/json-rules';
import {
  composeNarrowed,
  type LensLoopOption,
  type LensValueOption,
  lensScopeSurface,
  type RuleBuilderSource,
} from '@inixiative/rules-builder';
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
) => {
  const lens = useMemo<Lens | LensNarrowing | undefined>(
    () => (source ? composeNarrowed(source) : undefined),
    [source],
  );
  const [frames, setFrames] = useState<EmailScopeFrame[]>([]);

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
    [enclosingBindings],
  );

  const leave = useCallback(() => setFrames((current) => current.slice(0, -1)), []);
  const reset = useCallback(() => setFrames([]), []);

  return { lens, frames, rows, enter, leave, reset };
};
