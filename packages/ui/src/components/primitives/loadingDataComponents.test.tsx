/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { List } from '@template/ui/components/primitives/List';
import { Table } from '@template/ui/components/primitives/Table';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

type Row = { id: string; name: string; role: string };
const columns = [
  { key: 'name', label: 'Name' },
  { key: 'role', label: 'Role' },
];

describe('Table', () => {
  test('a loading table keeps its header and draws skeleton items, never the empty state', () => {
    const { container } = render(
      <Table<Row> columns={columns} data={undefined} keyExtractor={(row) => row.id} />,
    );
    expect(screen.getByText('Name')).toBeTruthy();
    expect(screen.getByText('Role')).toBeTruthy();
    expect(screen.queryByText('Nothing here yet')).toBeNull();
    expect(container.querySelectorAll('tbody tr')).toHaveLength(5);
    expect(container.querySelectorAll('tbody:first-of-type td')).toHaveLength(2);
  });

  test("a column's skeleton is drawn while loading and kept invisibly under each loaded cell", () => {
    const badgeColumns = [
      { key: 'name', label: 'Name' },
      { key: 'role', label: 'Role', skeleton: <span data-testid="role-shape">role</span> },
    ];
    const { rerender } = render(
      <Table<Row> columns={badgeColumns} data={undefined} keyExtractor={(row) => row.id} />,
    );
    expect(screen.getAllByTestId('role-shape')).toHaveLength(5);
    rerender(
      <Table<Row>
        columns={badgeColumns}
        data={[{ id: '1', name: 'Ada', role: 'owner' }]}
        keyExtractor={(row) => row.id}
      />,
    );
    const shape = screen.getByTestId('role-shape').parentElement as HTMLElement;
    expect(shape.className).toContain('invisible');
    expect(screen.getByText('owner')).toBeTruthy();
  });

  test('an item drawn as several rows gets its own tbody, loading and loaded', () => {
    const rows = (name: string) => (
      <>
        <tr>
          <td>{name} source</td>
        </tr>
        <tr>
          <td>{name} target</td>
        </tr>
      </>
    );
    const { container, rerender } = render(
      <Table<Row>
        columns={columns}
        data={undefined}
        keyExtractor={(row) => row.id}
        renderItemRows={(row) => rows(row.name)}
        skeletonItemRows={rows('skeleton')}
      />,
    );
    expect(container.querySelectorAll('tbody')).toHaveLength(5);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(10);
    rerender(
      <Table<Row>
        columns={columns}
        data={[
          { id: '1', name: 'Ada', role: 'owner' },
          { id: '2', name: 'Alan', role: 'member' },
        ]}
        keyExtractor={(row) => row.id}
        renderItemRows={(row) => rows(row.name)}
        skeletonItemRows={rows('skeleton')}
      />,
    );
    expect(container.querySelectorAll('tbody')).toHaveLength(2);
    expect(container.querySelector('tbody[data-key="2"]')?.textContent).toBe(
      'Alan sourceAlan target',
    );
    expect(screen.getByText('Name')).toBeTruthy();
  });
});

describe('List', () => {
  test('a loading list draws skeleton items, not its empty message', () => {
    const { container } = render(
      <List<Row>
        items={undefined}
        emptyMessage="No rows"
        renderItem={(row) => <li key={row.id}>{row.name}</li>}
      />,
    );
    expect(screen.queryByText('No rows')).toBeNull();
    expect(container.querySelectorAll('li')).toHaveLength(3);
  });

  test('a loading list draws its skeleton item three times', () => {
    render(
      <List<Row>
        items={undefined}
        skeletonItem={<li data-testid="row-shape">row</li>}
        renderItem={(row) => <li key={row.id}>{row.name}</li>}
      />,
    );
    expect(screen.getAllByTestId('row-shape')).toHaveLength(3);
  });

  test('a loaded empty list shows its empty message', () => {
    render(
      <List<Row>
        items={[]}
        emptyMessage="No rows"
        renderItem={(row) => <li key={row.id}>{row.name}</li>}
      />,
    );
    expect(screen.getByText('No rows')).toBeTruthy();
  });
});
