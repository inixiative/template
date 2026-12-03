/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { Separator } from '@template/ui/components/primitives/Separator';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('Separator', () => {
  test('is a horizontal separator by default', () => {
    render(<Separator />);
    const separator = screen.getByRole('separator');
    expect(separator.getAttribute('aria-orientation')).not.toBe('vertical');
    expect(separator.className).toContain('h-px');
  });

  test('a vertical separator stretches along its row', () => {
    render(<Separator orientation="vertical" />);
    const separator = screen.getByRole('separator');
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
    expect(separator.className).toContain('self-stretch');
  });

  test('renders nothing when show is false', () => {
    render(<Separator show={false} />);
    expect(screen.queryByRole('separator')).toBeNull();
  });
});
