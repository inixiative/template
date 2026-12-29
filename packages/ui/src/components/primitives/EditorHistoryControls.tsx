/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Button } from '@template/ui/components/primitives/Button';
import type { EditorHistoryHandle } from '@template/ui/hooks/useEditor';

export type EditorHistoryControlsProps = {
  editor: EditorHistoryHandle;
  showReset?: boolean;
};

export const EditorHistoryControls = ({ editor, showReset = true }: EditorHistoryControlsProps) => (
  <>
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!editor.canUndo}
      onClick={editor.undo}
    >
      Undo
    </Button>
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!editor.canRedo}
      onClick={editor.redo}
    >
      Redo
    </Button>
    {showReset && (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!editor.isDirty}
        onClick={() => editor.reset()}
      >
        Reset
      </Button>
    )}
  </>
);
