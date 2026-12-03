/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { OptionIcon } from '@template/ui/components/primitives/OptionIcon';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('OptionIcon', () => {
  test('draws a URL as an image named by the label', () => {
    render(<OptionIcon icon="/logos/sales.svg" label="Sales" />);
    expect(screen.getByAltText('Sales').getAttribute('src')).toBe('/logos/sales.svg');
  });

  test('draws an iconify name as a hidden decorative icon', () => {
    const { container } = render(<OptionIcon icon="lucide:user" label="Member" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('');
  });

  test('draws anything else as text', () => {
    const { container } = render(<OptionIcon icon="★" label="Starred" />);
    expect(container.textContent).toBe('★');
  });
});
