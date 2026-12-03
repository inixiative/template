/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { RuleSurfacePane } from '@template/ui/components/rules/RuleSurfacePane';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('RuleSurfacePane', () => {
  test('renders the error line once the fetch has failed', () => {
    render(
      <RuleSurfacePane surface={undefined} isLoading={false} isError render={() => <p>never</p>} />,
    );
    expect(screen.getByText('Couldn’t load the condition surface. Try again.')).toBeTruthy();
    expect(screen.queryByText('never')).toBeNull();
  });

  test('renders the loading line while fetching and when data is absent', () => {
    render(
      <RuleSurfacePane surface={undefined} isLoading isError={false} render={() => <p>never</p>} />,
    );
    expect(screen.getByText('Loading the condition surface…')).toBeTruthy();
  });

  test('renders through render once the surface is present, and honours message overrides', () => {
    render(
      <RuleSurfacePane
        surface={{ model: 'Member' }}
        isLoading={false}
        isError={false}
        render={(surface) => <p>surface for {surface.model}</p>}
      />,
    );
    expect(screen.getByText('surface for Member')).toBeTruthy();

    render(
      <RuleSurfacePane
        surface={undefined}
        isLoading={false}
        isError
        errorMessage="Couldn’t load the variables. Try again."
        render={() => null}
      />,
    );
    expect(screen.getByText('Couldn’t load the variables. Try again.')).toBeTruthy();
  });
});
