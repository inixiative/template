/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, it, mock } from 'bun:test';
import {
  MarkupEditor,
  type MarkupEditorHandle,
  MarkupFormat,
  type MarkupSelection,
  type MarkupShortcut,
} from '@template/ui/components/primitives/MarkupEditor';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';

const TEST_SHORTCUTS: readonly MarkupShortcut[] = [
  { key: 'b', before: '<strong>', after: '</strong>' },
  { key: 'i', before: '<em>', after: '</em>' },
];

afterEach(cleanup);

const renderHarness = (options?: {
  initial?: string;
  format?: MarkupFormat;
  shortcuts?: readonly MarkupShortcut[];
  multiline?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}) => {
  const ref = createRef<MarkupEditorHandle>();
  const commits: (boolean | undefined)[] = [];
  const selections: MarkupSelection[] = [];

  const Harness = () => {
    const [value, setValue] = useState(options?.initial ?? '');
    return (
      <div>
        <MarkupEditor
          ref={ref}
          aria-label="Editor"
          format={options?.format ?? 'mjml'}
          shortcuts={options?.shortcuts}
          multiline={options?.multiline ?? true}
          disabled={options?.disabled}
          readOnly={options?.readOnly}
          value={value}
          onChange={(next, changeOpts) => {
            commits.push(changeOpts?.commit);
            setValue(next);
          }}
          onSelectionChange={(selection) => selections.push(selection)}
        />
        <button type="button">Palette action</button>
      </div>
    );
  };

  render(<Harness />);
  const element = screen.getByLabelText('Editor') as HTMLTextAreaElement | HTMLInputElement;
  const button = screen.getByRole('button', { name: 'Palette action' });
  return { ref, element, button, commits, selections };
};

describe('MarkupEditor', () => {
  it('tracks selection across blur and restores caret without clobbering onSelectionChange', () => {
    const { ref, element, button, commits, selections } = renderHarness({ initial: 'Hello world' });
    fireEvent.focus(element);
    element.setSelectionRange(5, 5);
    fireEvent.select(element);
    button.focus();

    expect(ref.current?.currentSelection()).toEqual({ from: 5, to: 5, value: 'Hello world' });

    act(() => {
      ref.current?.insertAtSelection('<mj-text></mj-text>', '<mj-text>'.length);
    });
    expect(element.value).toBe('Hello<mj-text></mj-text> world');
    expect(commits.at(-1)).toBe(true);
    expect(selections.at(-1)).toEqual({
      from: 14,
      to: 14,
      value: 'Hello<mj-text></mj-text> world',
    });

    act(() => {
      ref.current?.replaceRange(0, 5, 'Hi');
    });
    expect(element.value).toBe('Hi<mj-text></mj-text> world');
    expect(ref.current?.currentSelection()).toEqual({
      from: 2,
      to: 2,
      value: 'Hi<mj-text></mj-text> world',
    });
  });

  it('commits typing without commit flag and supports single-line input mode', () => {
    const { element, commits, ref } = renderHarness({
      initial: 'Subject',
      multiline: false,
      format: MarkupFormat.plainText,
    });
    expect(element.tagName).toBe('INPUT');

    fireEvent.change(element, { target: { value: 'Welcome' } });
    expect(commits).toEqual([undefined]);

    act(() => {
      ref.current?.insertAtSelection(' {{recipient.name}}');
    });
    expect(element.value).toBe('Welcome {{recipient.name}}');
    expect(commits).toEqual([undefined, true]);
  });

  it('wraps selection on configured shortcuts and chains inner selection', () => {
    const { element, ref } = renderHarness({
      initial: '<mj-text>Hello world</mj-text>',
      format: 'mjml',
      shortcuts: TEST_SHORTCUTS,
    });
    fireEvent.focus(element);
    element.setSelectionRange(15, 20);
    fireEvent.select(element);

    fireEvent.keyDown(element, { key: 'b', metaKey: true });
    expect(element.value).toBe('<mj-text>Hello <strong>world</strong></mj-text>');
    expect(ref.current?.currentSelection()).toEqual({
      from: 23,
      to: 28,
      value: '<mj-text>Hello <strong>world</strong></mj-text>',
    });

    element.setSelectionRange(23, 28);
    fireEvent.keyDown(element, { key: 'i', ctrlKey: true });
    expect(element.value).toBe('<mj-text>Hello <strong><em>world</em></strong></mj-text>');
  });

  it('applies default format shortcuts for markdown and html, leaves mjml gated, and lets explicit shortcuts override', () => {
    const markdownHarness = renderHarness({
      initial: 'Hello world',
      format: MarkupFormat.markdown,
    });
    fireEvent.focus(markdownHarness.element);
    markdownHarness.element.setSelectionRange(6, 11);
    fireEvent.select(markdownHarness.element);
    fireEvent.keyDown(markdownHarness.element, { key: 'b', metaKey: true });
    expect(markdownHarness.element.value).toBe('Hello **world**');
    markdownHarness.element.setSelectionRange(8, 13);
    fireEvent.keyDown(markdownHarness.element, { key: 'i', ctrlKey: true });
    expect(markdownHarness.element.value).toBe('Hello ***world***');
    cleanup();

    const htmlHarness = renderHarness({ initial: '<p>Hello world</p>', format: MarkupFormat.html });
    fireEvent.focus(htmlHarness.element);
    htmlHarness.element.setSelectionRange(9, 14);
    fireEvent.select(htmlHarness.element);
    fireEvent.keyDown(htmlHarness.element, { key: 'b', metaKey: true });
    expect(htmlHarness.element.value).toBe('<p>Hello <strong>world</strong></p>');
    cleanup();

    const mjmlHarness = renderHarness({
      initial: '<mj-section>world</mj-section>',
      format: MarkupFormat.mjml,
    });
    fireEvent.focus(mjmlHarness.element);
    mjmlHarness.element.setSelectionRange(12, 17);
    fireEvent.select(mjmlHarness.element);
    fireEvent.keyDown(mjmlHarness.element, { key: 'b', metaKey: true });
    expect(mjmlHarness.element.value).toBe('<mj-section>world</mj-section>');
    cleanup();

    const overridden = renderHarness({
      initial: 'Hello world',
      format: MarkupFormat.markdown,
      shortcuts: [],
    });
    fireEvent.focus(overridden.element);
    overridden.element.setSelectionRange(6, 11);
    fireEvent.keyDown(overridden.element, { key: 'b', metaKey: true });
    expect(overridden.element.value).toBe('Hello world');
  });

  it('ignores shortcuts in plainText format or when disabled/readOnly', () => {
    const onChange = mock(() => {});
    const ref = createRef<MarkupEditorHandle>();

    const { rerender } = render(
      <MarkupEditor
        ref={ref}
        aria-label="Plain"
        format={MarkupFormat.plainText}
        value="hello"
        onChange={onChange}
      />,
    );
    const input = screen.getByLabelText('Plain') as HTMLTextAreaElement;
    fireEvent.focus(input);
    input.setSelectionRange(0, 5);
    fireEvent.keyDown(input, { key: 'b', metaKey: true });
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <MarkupEditor
        ref={ref}
        aria-label="Plain"
        format="mjml"
        shortcuts={TEST_SHORTCUTS}
        value="hello"
        disabled
        onChange={onChange}
      />,
    );
    fireEvent.keyDown(input, { key: 'b', metaKey: true });
    act(() => {
      ref.current?.insertAtSelection('x');
      ref.current?.wrapSelection('<strong>', '</strong>');
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
