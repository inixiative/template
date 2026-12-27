/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, spyOn, test } from 'bun:test';
import { QueryClientProvider, queryOptions, skipToken, useQuery } from '@tanstack/react-query';
import { Table } from '@template/ui/components/primitives/Table';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
import { toast } from '@template/ui/lib/toast';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ReactElement, useState } from 'react';

afterEach(cleanup);

const makeRead = (name: string) => {
  const read = {
    isFailing: false,
    held: undefined as Promise<void> | undefined,
    count: 0,
    query: queryOptions({
      queryKey: [name],
      retry: false,
      queryFn: async () => {
        read.count++;
        await read.held;
        if (read.isFailing) throw new Error(`${name} failed`);
        return `${name} rows`;
      },
    }),
  };
  return read;
};
type Read = ReturnType<typeof makeRead>;

const Part = ({ read }: { read: Read }) => (
  <Skeleton query={read.query}>{(rows) => <p>{rows ?? 'skeleton'}</p>}</Skeleton>
);

const renderWithQueries = (page: ReactElement) => {
  const queryClient = createAppQueryClient();
  render(<QueryClientProvider client={queryClient}>{page}</QueryClientProvider>);
  return queryClient;
};

const skeletonCount = () => document.querySelectorAll('[data-skeleton]').length;
const hold = (read: Read) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  read.held = promise;
  return () => act(async () => resolve());
};

test('the same table stays from loading to loaded, and loading is announced once', async () => {
  const read = makeRead('members');
  const release = hold(read);
  renderWithQueries(
    <Skeleton query={read.query}>
      {(name) => (
        <Table
          columns={[{ key: 'name', label: 'Name' }]}
          data={name ? [{ name }] : undefined}
          keyExtractor={(row) => row.name}
        />
      )}
    </Skeleton>,
  );
  const table = screen.getByRole('table');
  const status = screen.getByRole('status');
  expect(skeletonCount()).toBe(1);
  expect(screen.getAllByRole('row')).toHaveLength(6);
  expect(status.textContent).toBe('Loading…');

  await release();
  await screen.findByText('members rows');
  expect(screen.getByRole('table')).toBe(table);
  expect(screen.getByRole('status')).toBe(status);
  expect(status.textContent).toBe('');
  expect(skeletonCount()).toBe(0);
});

test('a refresh keeps the loaded content on screen, while it runs and when it fails', async () => {
  const read = makeRead('members');
  const queryClient = renderWithQueries(<Part read={read} />);
  await screen.findByText('members rows');

  const release = hold(read);
  read.isFailing = true;
  act(() => void queryClient.invalidateQueries());
  await waitFor(() => expect(read.count).toBe(2));
  expect(skeletonCount()).toBe(0);

  await release();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  screen.getByText('members rows');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a failed read shows its error in its own part of the page, and Try again recovers', async () => {
  const broken = makeRead('broken');
  broken.isFailing = true;
  renderWithQueries(
    <>
      <Part read={broken} />
      <Part read={makeRead('working')} />
    </>,
  );
  await screen.findByText('broken failed');
  await screen.findByText('working rows');

  broken.isFailing = false;
  const release = hold(broken);
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('skeleton');
  await release();
  await screen.findByText('broken rows');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('parts that share a failed read recover together from a live refresh', async () => {
  const read = makeRead('shared');
  read.isFailing = true;
  const queryClient = renderWithQueries(
    <>
      <Part read={read} />
      <Part read={read} />
    </>,
  );
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));

  read.isFailing = false;
  await act(() => queryClient.invalidateQueries());
  await waitFor(() => expect(screen.getAllByText('shared rows')).toHaveLength(2));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a failed page does not follow to the next page', async () => {
  const pages = [makeRead('page 1'), makeRead('page 2')];
  pages[0].isFailing = true;
  const Paged = () => {
    const [index, setIndex] = useState(0);
    return (
      <>
        <button type="button" onClick={() => setIndex(1)}>
          Next
        </button>
        <Part read={pages[index]} />
      </>
    );
  };
  renderWithQueries(<Paged />);
  await screen.findByText('page 1 failed');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('page 2 rows');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('content inside two Skeletons is a skeleton until both reads land', async () => {
  const [outer, inner] = [makeRead('outer'), makeRead('inner')];
  const release = hold(outer);
  renderWithQueries(
    <Skeleton query={outer.query}>
      {(rows) => (
        <>
          <p>{rows ?? 'skeleton'}</p>
          <Part read={inner} />
        </>
      )}
    </Skeleton>,
  );
  const innerRows = await screen.findByText('inner rows');
  expect(innerRows.closest('[data-skeleton][inert]')).toBeTruthy();

  await release();
  await screen.findByText('outer rows');
  expect(skeletonCount()).toBe(0);
});

test('a read that waits for a pushed snapshot is a skeleton, not an empty state', async () => {
  const query = queryOptions<string>({ queryKey: ['pushed'], queryFn: skipToken });
  const queryClient = renderWithQueries(
    <Skeleton query={query}>{(rows) => <p>{rows}</p>}</Skeleton>,
  );
  expect(skeletonCount()).toBe(1);
  await act(async () => void queryClient.setQueryData(['pushed'], 'pushed rows'));
  await screen.findByText('pushed rows');
  expect(skeletonCount()).toBe(0);
});

test('content that crashes while drawing takes down its own part of the page only', async () => {
  const consoleError = spyOn(console, 'error').mockImplementation(() => {});
  const Crashing = () => {
    throw new Error('Crashed while drawing');
  };
  renderWithQueries(
    <>
      <p>Rest of the page</p>
      <Skeleton query={makeRead('members').query}>{(rows) => rows && <Crashing />}</Skeleton>
    </>,
  );
  await screen.findByText('Crashed while drawing');
  screen.getByText('Rest of the page');
  consoleError.mockRestore();
});

test("a Skeleton can say what failed in the user's words, with the server's reason below", async () => {
  const read = makeRead('members');
  read.isFailing = true;
  renderWithQueries(
    <Skeleton query={read.query} errorMessage="Members could not be loaded.">
      {(rows) => rows}
    </Skeleton>,
  );
  await screen.findByText('Members could not be loaded.');
  screen.getByText('members failed');
});

const skeletonBehind = (alert: HTMLElement) =>
  alert.previousElementSibling as HTMLElement & { inert: boolean };

test('a failed read keeps the space its skeleton took, out of sight and out of reach', async () => {
  const read = makeRead('members');
  read.isFailing = true;
  renderWithQueries(<Part read={read} />);
  const skeleton = skeletonBehind(await screen.findByRole('alert'));
  expect(skeleton.textContent).toBe('skeleton');
  expect(skeleton.style.visibility).toBe('hidden');
  expect(skeleton.hasAttribute('inert')).toBe(true);
});

test('a crash keeps that space too, and clears when new data arrives', async () => {
  const consoleError = spyOn(console, 'error').mockImplementation(() => {});
  const query = queryOptions<string>({ queryKey: ['members'], queryFn: () => 'broken rows' });
  const Rows = ({ rows }: { rows?: string }) => {
    if (rows === 'broken rows') throw new Error('Crashed while drawing');
    return <p>{rows ?? 'skeleton'}</p>;
  };
  const queryClient = renderWithQueries(
    <Skeleton query={query}>{(rows) => <Rows rows={rows} />}</Skeleton>,
  );
  const alert = await screen.findByRole('alert');
  expect(skeletonBehind(alert).textContent).toBe('skeleton');

  await act(async () => void queryClient.setQueryData(['members'], 'good rows'));
  await screen.findByText('good rows');
  expect(screen.queryByRole('alert')).toBeNull();
  consoleError.mockRestore();
});

test('content that cannot draw its skeleton either still shows the error', async () => {
  const consoleError = spyOn(console, 'error').mockImplementation(() => {});
  const Crashing = () => {
    throw new Error('Crashed while drawing');
  };
  renderWithQueries(<Skeleton query={makeRead('members').query}>{() => <Crashing />}</Skeleton>);
  await screen.findByText('Crashed while drawing');
  consoleError.mockRestore();
});

test('whatever is inside a loading Skeleton is blank and out of reach', () => {
  const read = makeRead('members');
  hold(read);
  renderWithQueries(
    <Skeleton query={read.query}>
      {(rows) => (
        <section>
          <p>{rows?.length ?? 0} connected</p>
          <button type="button">Connect</button>
        </section>
      )}
    </Skeleton>,
  );
  expect(screen.getByText('0 connected').closest('[data-skeleton][inert]')).toBeTruthy();
});

test("the error says what the API's guidance means, with the way to act on it", async () => {
  const failWith = (guidance: string) =>
    queryOptions<string>({
      queryKey: [guidance],
      retry: false,
      queryFn: () => Promise.reject({ message: 'Not allowed', guidance }),
    });
  renderWithQueries(
    <>
      <Skeleton query={failWith('requestPermission')}>{(rows) => rows}</Skeleton>
      <Skeleton query={failWith('reauthenticate')}>{(rows) => rows}</Skeleton>
      <Skeleton query={failWith('refreshAndRetry')}>{(rows) => rows}</Skeleton>
    </>,
  );
  await screen.findByText('Contact an administrator to request access.');
  await screen.findByText('Your sign-in has ended. Please log in again.');
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
    'Try again',
    'Login',
    'Try again',
    'Refresh',
    'Try again',
  ]);
});

test('trying again inside a form does not submit the form', async () => {
  const read = makeRead('choices');
  read.isFailing = true;
  let submitCount = 0;
  renderWithQueries(
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submitCount++;
      }}
    >
      <Part read={read} />
    </form>,
  );

  const tryAgain = await screen.findByRole('button', { name: 'Try again' });
  read.isFailing = false;
  fireEvent.click(tryAgain);

  await screen.findByText('choices rows');
  expect(submitCount).toBe(0);
});

test('a failed initial load inside Skeleton shows only the error card (no toast), while a failed refresh toasts once', async () => {
  const toastSpy = spyOn(toast, 'error').mockImplementation(() => 'toast');
  try {
    const read = makeRead('members');
    read.isFailing = true;
    const queryClient = renderWithQueries(<Part read={read} />);

    await screen.findByText('members failed');
    expect(toastSpy).not.toHaveBeenCalled();

    read.isFailing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('members rows');
    expect(toastSpy).not.toHaveBeenCalled();

    read.isFailing = true;
    act(() => void queryClient.invalidateQueries());
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    screen.getByText('members rows');
    expect(screen.queryByRole('alert')).toBeNull();
  } finally {
    toastSpy.mockRestore();
  }
});

test('a failed initial load outside Skeleton still shows an error toast', async () => {
  const toastSpy = spyOn(toast, 'error').mockImplementation(() => 'toast');
  try {
    const read = makeRead('background');
    read.isFailing = true;
    const Bare = () => {
      useQuery(read.query);
      return null;
    };
    renderWithQueries(<Bare />);
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
  } finally {
    toastSpy.mockRestore();
  }
});

test('a co-observer like useLoadedData does not clobber Skeleton error-card suppression on initial load or page switch', async () => {
  const toastSpy = spyOn(toast, 'error').mockImplementation(() => 'toast');
  try {
    const pages = [makeRead('list-page-1'), makeRead('list-page-2')];
    pages[0].isFailing = true;
    pages[1].isFailing = true;
    const ListPage = () => {
      const [pageIndex, setPageIndex] = useState(0);
      const active = pages[pageIndex];
      useLoadedData(active.query);
      return (
        <>
          <button type="button" onClick={() => setPageIndex(1)}>
            Next
          </button>
          <Part read={active} />
        </>
      );
    };
    renderWithQueries(<ListPage />);

    await screen.findByText('list-page-1 failed');
    expect(toastSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('list-page-2 failed');
    expect(toastSpy).not.toHaveBeenCalled();
  } finally {
    toastSpy.mockRestore();
  }
});
