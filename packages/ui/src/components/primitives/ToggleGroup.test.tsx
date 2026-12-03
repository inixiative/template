/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { ToggleGroup, ToggleGroupItem } from '@template/ui/components/primitives/ToggleGroup';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

afterEach(cleanup);

const Harness = ({ onValueChange }: { onValueChange?: (value: 'desktop' | 'phone') => void }) => {
  const [value, setValue] = useState<'desktop' | 'phone'>('desktop');
  return (
    <ToggleGroup
      aria-label="Preview size"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
    >
      <ToggleGroupItem value="desktop">Desktop</ToggleGroupItem>
      <ToggleGroupItem value="phone">Phone</ToggleGroupItem>
    </ToggleGroup>
  );
};

describe('ToggleGroup', () => {
  test('presses exactly the selected item and moves the press on click', () => {
    const onValueChange = mock((_value: string) => {});
    render(<Harness onValueChange={onValueChange} />);

    expect(screen.getByRole('button', { name: 'Desktop' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Phone' }).getAttribute('aria-pressed')).toBe(
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Phone' }));

    expect(onValueChange).toHaveBeenCalledWith('phone');
    expect(screen.getByRole('button', { name: 'Phone' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Desktop' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  test('sizes to its content by default', () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Preview size' }).className).not.toContain('w-full');
    expect(screen.getByRole('button', { name: 'Desktop' }).className).not.toContain('flex-1');
  });

  test('width="full" stretches the group and gives every item an equal share', () => {
    render(
      <ToggleGroup aria-label="Range" width="full" value="a" onValueChange={() => {}}>
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </ToggleGroup>,
    );
    expect(screen.getByRole('group', { name: 'Range' }).className).toContain('w-full');
    expect(screen.getByRole('button', { name: 'A' }).className).toContain('flex-1');
    expect(screen.getByRole('button', { name: 'B' }).className).toContain('flex-1');
  });

  test('pads its track so the pressed item sits inside it', () => {
    render(<Harness />);
    const group = screen.getByRole('group', { name: 'Preview size' });
    expect(group.className).toContain('bg-muted');
    expect(group.className).toContain('p-1');
  });

  test('a disabled group refuses clicks', () => {
    const onValueChange = mock((_value: string) => {});
    render(
      <ToggleGroup aria-label="Range" disabled value="a" onValueChange={onValueChange}>
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </ToggleGroup>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'B' }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
