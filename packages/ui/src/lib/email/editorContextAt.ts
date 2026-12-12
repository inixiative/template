/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { componentTagPattern } from '@template/email/render/authoring';

export type EditorContext = {
  componentSlug: string | null;
  slotName: string | null;
  isSlotDefault: boolean;
  slotMarker: { from: number; to: number } | null;
};

type OpenTag = {
  kind: 'component' | 'slot';
  name: string;
  isDefault: boolean;
  from: number;
  to: number;
};

const isOpenTagKind = (kind: string | undefined): kind is OpenTag['kind'] =>
  kind === 'component' || kind === 'slot';

export const editorContextAt = (doc: string, offset: number): EditorContext => {
  const stack: OpenTag[] = [];

  for (const match of doc.matchAll(componentTagPattern())) {
    if (match.index >= offset) break;
    const [, marker, kind, name, modifier] = match;
    if (!isOpenTagKind(kind)) continue;
    if (marker === '#') {
      stack.push({
        kind,
        name: name ?? '',
        isDefault: modifier === 'default',
        from: match.index,
        to: match.index + match[0].length,
      });
      continue;
    }
    const index = stack.findLastIndex((open) => open.kind === kind && open.name === name);
    if (index !== -1) stack.splice(index);
  }

  const component = stack.findLast((open) => open.kind === 'component');
  const slot = stack.findLast((open) => open.kind === 'slot');

  return {
    componentSlug: component?.name ?? null,
    slotName: slot?.name ?? null,
    isSlotDefault: slot?.isDefault ?? false,
    slotMarker: slot ? { from: slot.from, to: slot.to } : null,
  };
};
