/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { DetailPanel } from '@template/ui/components/layout/DetailPanel';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

describe('DetailPanel', () => {
  it('renders header, body, docked footer in the main column, and split pane', () => {
    render(
      <DetailPanel
        header={<div>Panel header</div>}
        footer={<div>Docked palette</div>}
        split={<div>Preview pane</div>}
      >
        <div>Editor body</div>
      </DetailPanel>,
    );

    expect(screen.getByText('Panel header')).toBeTruthy();
    expect(screen.getByText('Editor body')).toBeTruthy();
    expect(screen.getByText('Docked palette')).toBeTruthy();
    expect(screen.getByText('Preview pane')).toBeTruthy();
  });
});
