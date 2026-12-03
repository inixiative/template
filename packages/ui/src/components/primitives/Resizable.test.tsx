/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@template/ui/components/primitives/Resizable';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const Triptych = ({
  orientation = 'horizontal',
  layoutStorageKey,
}: {
  orientation?: 'horizontal' | 'vertical';
  layoutStorageKey?: string;
}) => (
  <ResizablePanelGroup
    orientation={orientation}
    layoutStorageKey={layoutStorageKey}
    className="custom-group"
  >
    <ResizablePanel id="rail" defaultSize="20%" minSize="10%">
      rail
    </ResizablePanel>
    <ResizableHandle withHandle />
    <ResizablePanel id="editor" defaultSize="80%">
      editor
    </ResizablePanel>
  </ResizablePanelGroup>
);

describe('Resizable', () => {
  test('renders its panels and stamps the data-slot hooks', () => {
    const { container } = render(<Triptych />);
    expect(screen.getByText('rail')).toBeTruthy();
    expect(screen.getByText('editor')).toBeTruthy();
    expect(container.querySelector('[data-slot="resizable-panel-group"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
    expect(container.querySelector('[data-slot="resizable-handle"]')).not.toBeNull();
  });

  test('keeps the caller className on the group', () => {
    const { container } = render(<Triptych />);
    expect(container.querySelector('[data-slot="resizable-panel-group"]')?.className).toContain(
      'custom-group',
    );
  });

  test('exposes the handle as a separator, so it is reachable by keyboard', () => {
    render(<Triptych />);
    expect(screen.getByRole('separator')).toBeTruthy();
  });

  test('a vertical group orients its separator the other way', () => {
    render(<Triptych orientation="vertical" />);
    expect(screen.getByRole('separator').getAttribute('aria-orientation')).toBe('horizontal');
  });

  test('a stored layout key renders the same group', () => {
    const { container } = render(<Triptych layoutStorageKey="workbench" />);
    expect(container.querySelector('[data-slot="resizable-panel-group"]')?.className).toContain(
      'custom-group',
    );
    expect(container.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
  });
});
