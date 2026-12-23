import { afterEach, describe, expect, it } from 'bun:test';
import { ThemeSelector } from '@template/ui/components/primitives/ThemeSelector';
import { useAppStore } from '@template/ui/store';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const initialState = useAppStore.getState();

const pressedOptions = () =>
  screen.getAllByRole('button', { pressed: true }).map((button) => button.textContent);

describe('ThemeSelector', () => {
  afterEach(() => {
    cleanup();
    useAppStore.setState(initialState);
  });

  it('marks the current theme and stores the one the user picks', () => {
    initialState.ui.setTheme('system');
    render(<ThemeSelector />);
    expect(pressedOptions()).toEqual(['System']);

    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(useAppStore.getState().ui.theme).toBe('dark');
    expect(pressedOptions()).toEqual(['Dark']);

    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    expect(useAppStore.getState().ui.theme).toBe('light');
  });
});
