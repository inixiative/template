/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { ScrollArea } from '@template/ui/components/primitives/ScrollArea';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('ScrollArea', () => {
  test('scrolls vertically by default and keeps the caller className', () => {
    render(
      <ScrollArea className="max-h-40" data-testid="area">
        content
      </ScrollArea>,
    );
    const area = screen.getByTestId('area');
    expect(area.className).toContain('overflow-y-auto');
    expect(area.className).toContain('max-h-40');
    expect(area.textContent).toBe('content');
  });

  test('scrolls horizontally when asked', () => {
    render(<ScrollArea orientation="horizontal" data-testid="area" />);
    expect(screen.getByTestId('area').className).toContain('overflow-x-auto');
  });

  test('renders nothing when show is false', () => {
    render(<ScrollArea show={false} data-testid="area" />);
    expect(screen.queryByTestId('area')).toBeNull();
  });
});
