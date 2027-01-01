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
} from '@template/ui/components/primitives/MarkupEditor';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';

afterEach(cleanup);

const renderHarness = (options?: {
  initial?: string;
  format?: MarkupFormat;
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
          format={options?.format ?? MarkupFormat.mjml}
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

  it('applies format shortcuts from markupPaletteAt across mjml, html, and markdown', () => {
    const mjmlText = renderHarness({
      initial: '<mj-text>Hello world</mj-text>',
      format: MarkupFormat.mjml,
    });
    fireEvent.focus(mjmlText.element);
    mjmlText.element.setSelectionRange(15, 20);
    fireEvent.select(mjmlText.element);
    fireEvent.keyDown(mjmlText.element, { key: 'b', metaKey: true });
    expect(mjmlText.element.value).toBe('<mj-text>Hello <strong>world</strong></mj-text>');
    expect(mjmlText.ref.current?.currentSelection()).toEqual({
      from: 23,
      to: 28,
      value: '<mj-text>Hello <strong>world</strong></mj-text>',
    });
    mjmlText.element.setSelectionRange(23, 28);
    fireEvent.keyDown(mjmlText.element, { key: 'i', ctrlKey: true });
    expect(mjmlText.element.value).toBe('<mj-text>Hello <strong><em>world</em></strong></mj-text>');
    cleanup();

    const mjmlSection = renderHarness({
      initial: '<mj-section>world</mj-section>',
      format: MarkupFormat.mjml,
    });
    fireEvent.focus(mjmlSection.element);
    mjmlSection.element.setSelectionRange(12, 17);
    fireEvent.select(mjmlSection.element);
    fireEvent.keyDown(mjmlSection.element, { key: 'b', metaKey: true });
    expect(mjmlSection.element.value).toBe('<mj-section>world</mj-section>');
    cleanup();

    const htmlHarness = renderHarness({
      initial: '<p>Hello world</p>',
      format: MarkupFormat.html,
    });
    fireEvent.focus(htmlHarness.element);
    htmlHarness.element.setSelectionRange(9, 14);
    fireEvent.select(htmlHarness.element);
    fireEvent.keyDown(htmlHarness.element, { key: 'b', metaKey: true });
    expect(htmlHarness.element.value).toBe('<p>Hello <strong>world</strong></p>');
    cleanup();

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
        format={MarkupFormat.html}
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
