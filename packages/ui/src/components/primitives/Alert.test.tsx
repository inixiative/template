/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { Alert, AlertDescription, AlertTitle } from '@template/ui/components/primitives/Alert';
import { FormErrorAlert } from '@template/ui/components/primitives/FormErrorAlert';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('Alert', () => {
  test('announces its title and description as an alert', () => {
    render(
      <Alert tone="warning">
        <AlertTitle>Unsaved changes</AlertTitle>
        <AlertDescription>Save before leaving.</AlertDescription>
      </Alert>,
    );

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Unsaved changes');
    expect(alert.textContent).toContain('Save before leaving.');
    expect(alert.className).toContain('--warning-4');
  });

  test('takes the theme card colours when no tone is given', () => {
    render(<Alert>Plain</Alert>);
    expect(screen.getByRole('alert').className).toContain('bg-card');
  });

  test('renders nothing when show is false or returns false', () => {
    render(
      <>
        <Alert show={false}>Hidden</Alert>
        <Alert show={() => false}>Also hidden</Alert>
      </>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('FormErrorAlert', () => {
  test('renders through a destructive Alert with its detail and action', () => {
    render(
      <FormErrorAlert
        message="Could not save"
        detail="code 42"
        action={<button type="button">Retry</button>}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('data-slot')).toBe('alert');
    expect(alert.className).toContain('--error-4');
    expect(alert.textContent).toContain('Could not save');
    expect(alert.textContent).toContain('code 42');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });
});
