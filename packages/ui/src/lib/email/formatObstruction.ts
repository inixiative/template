/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { componentTagPattern, isStructurallyBalanced } from '@template/email/render/authoring';
import { tokenizeMjmlForFormatting } from '@template/ui/lib/email/tokenizeMjmlForFormatting';

export type FormatObstruction = 'unbalanced-tags' | 'unbalanced-markers' | 'unclosed-component';

const componentDepth = (source: string): number => {
  let depth = 0;
  for (const [, marker, kind] of source.matchAll(componentTagPattern())) {
    if (kind !== 'component') continue;
    depth += marker === '#' ? 1 : -1;
  }
  return depth;
};

export const formatObstruction = (source: string): FormatObstruction | undefined => {
  if (componentDepth(source) !== 0) return 'unclosed-component';

  if (!isStructurallyBalanced(source)) return 'unbalanced-markers';
  const stack: string[] = [];
  for (const token of tokenizeMjmlForFormatting(source)) {
    if (token.kind === 'open') stack.push(token.name);
    if (token.kind === 'close' && stack.pop() !== token.name) return 'unbalanced-tags';
  }
  return stack.length === 0 ? undefined : 'unbalanced-tags';
};
