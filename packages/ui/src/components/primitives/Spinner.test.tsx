/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { Spinner } from '@template/ui/components/primitives/Spinner';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('Spinner', () => {
  test('announces loading by default', () => {
    render(<Spinner className="text-primary" />);
    const spinner = screen.getByRole('status', { name: 'Loading' });
    expect(spinner.getAttribute('data-slot')).toBe('spinner');
    expect(spinner.className).toContain('text-primary');
  });

  test('announces its own label', () => {
    render(<Spinner label="Rendering" />);
    expect(screen.getByRole('status', { name: 'Rendering' })).toBeTruthy();
  });

  test('renders nothing when show is false', () => {
    render(<Spinner show={() => false} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
