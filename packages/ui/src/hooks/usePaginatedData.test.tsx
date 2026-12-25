/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, it } from 'bun:test';
import {
  type OrganizationReadManyUsersResponse,
  organizationReadManyUsers,
  organizationReadManyUsersQueryKey,
} from '@template/sdk';
import { Pagination } from '@template/ui/components/primitives/Pagination';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { usePaginatedData } from '@template/ui/hooks/usePaginatedData';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { queryCapabilitiesFromOpenApi } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { OrganizationUsersPage } from '@template/ui/pages/OrganizationUsersPage';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { range } from 'es-toolkit';
import { type ReactElement, useState } from 'react';

type Member = OrganizationReadManyUsersResponse['data'][number];
type Answer = Response | Promise<Response>;

const otherOrganizationId = 'other-organization';

const SearchableMembers = ({ organizationId }: { organizationId: string }) => {
  const { query, pagination, search, setSearch } = usePaginatedData(
    {
      queryKey: organizationReadManyUsersQueryKey({ path: { id: organizationId } }),
      queryFn: apiQuery((requestOptions: Parameters<typeof organizationReadManyUsers>[0]) =>
        organizationReadManyUsers(requestOptions),
      ),
    },
    { config: queryCapabilitiesFromOpenApi('organizationReadManyUsers') },
  );
  return (
    <>
      <input
        aria-label="Search members"
        value={search}
        onChange={({ target }) => setSearch(target.value)}
      />
      <Skeleton query={query}>
        {(members) => members?.data?.map(({ id, name }) => <p key={id}>{name}</p>)}
      </Skeleton>
      {pagination && <Pagination {...pagination} />}
    </>
  );
};

const buildScenario = async (memberCount: number, otherMemberCount = 40) => {
  const actor = await buildActorInOrganization();
  const members = await Promise.all(
    range(1, memberCount + 1).map((number) => actor.buildOrganizationMember(`Member ${number}.`)),
  );
  const answerPage = (members: Member[], url: URL) => {
    const search = url.searchParams.get('search') ?? '';
    const rows = members.filter(({ name }) => name?.includes(search));
    const page = Number(url.searchParams.get('page'));
    const pageSize = Number(url.searchParams.get('pageSize'));
    const data = rows.slice((page - 1) * pageSize, page * pageSize);
    return jsonResponse<OrganizationReadManyUsersResponse>(
      paginatedBody(data, { page, pageSize, total: rows.length }),
    );
  };
  const run = (
    page: ReactElement,
    check: PageRun,
    answer: (url: URL, respond: () => Response) => Answer = (_url, respond) => respond(),
  ) => {
    const lastMembership = members[memberCount - 1].organizationUser;
    return withPage(
      page,
      {
        actor,
        path: `/users/members?org=${actor.organizationId}`,
        routes: {
          [`GET /api/v1/organization/${actor.organizationId}/users`]: (_request, url) =>
            answer(url, () => answerPage(members, url)),
          [`GET /api/v1/organization/${otherOrganizationId}/users`]: (_request, url) =>
            answerPage(members.slice(0, otherMemberCount), url),
          [`DELETE /api/v1/organizationUser/${lastMembership.id}`]: () => {
            members.pop();
            return new Response(null, { status: 204 });
          },
        },
      },
      check,
    );
  };
  const SwitchingPage = () => {
    const [organizationId, setOrganizationId] = useState(actor.organizationId);
    const switchOrganization = () =>
      setOrganizationId(
        organizationId === otherOrganizationId ? actor.organizationId : otherOrganizationId,
      );
    return (
      <>
        <button type="button" onClick={switchOrganization}>
          Switch
        </button>
        <OrganizationUsersPage organizationId={organizationId} />
      </>
    );
  };
  return {
    switchingPage: <SwitchingPage />,
    membersPage: <OrganizationUsersPage organizationId={actor.organizationId} />,
    searchableMembers: <SearchableMembers organizationId={actor.organizationId} />,
    run,
  };
};
const goTo = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const showRowsPerPage = (count: number) =>
  fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: String(count) } });
const removeMember = async (number: number) => {
  const row = await screen.findByRole('row', { name: new RegExp(`Member ${number}\\.`) });
  fireEvent.click(within(row).getByRole('button', { name: 'Remove member' }));
};

it('a list that fits on one page shows no pagination', async () => {
  const { membersPage, run } = await buildScenario(20);
  await run(membersPage, async () => {
    await screen.findByText('Member 20.');
    expect(screen.queryByText(/Showing/)).toBeNull();
    expect(screen.queryByLabelText('Rows per page')).toBeNull();
  });
});

it('the 21st row is on page 2, and page 1 stays in view until it arrives', async () => {
  const { membersPage, run } = await buildScenario(21);
  const { promise, resolve } = Promise.withResolvers<void>();
  await run(
    membersPage,
    async () => {
      await screen.findByText('Showing 1–20 of 21');
      const next = screen.getByRole('button', { name: 'Next page' });
      fireEvent.click(next);
      expect(screen.getByText('Member 1.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Next page' })).toBe(next);
      resolve();
      await screen.findByText('Member 21.');
      expect(screen.queryByText('Member 1.')).toBeNull();
      expect(screen.getByText('Showing 21–21 of 21')).toBeTruthy();
    },
    async (url, respond) => {
      if (url.searchParams.get('page') === '2') await promise;
      return respond();
    },
  );
});

it('a page that fails to load says so and loads on retry', async () => {
  const { membersPage, run } = await buildScenario(21);
  let isFailing = true;
  await run(
    membersPage,
    async () => {
      await screen.findByText('Member 1.');
      goTo('Page 2');
      const alert = await screen.findByRole('alert');
      isFailing = false;
      fireEvent.click(within(alert).getByRole('button'));
      await screen.findByText('Member 21.');
    },
    (url, respond) =>
      isFailing && url.searchParams.get('page') === '2'
        ? Response.json({ message: 'Members are unavailable' }, { status: 500 })
        : respond(),
  );
});

it('removing the only row of the last page goes back a page and never says the list is empty', async () => {
  const { membersPage, run } = await buildScenario(41);
  await run(membersPage, async () => {
    await screen.findByText('Member 1.');
    goTo('Last page');
    await screen.findByText('Member 41.');
    let wasEmpty = false;
    const observer = new MutationObserver(() => {
      if (screen.queryByText('No users in this organization yet')) wasEmpty = true;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    await removeMember(41);
    await screen.findByText('Member 40.');
    await screen.findByText('Showing 21–40 of 40');
    observer.disconnect();
    expect(wasEmpty).toBe(false);
  });
});

it("another organization's list opens on its own first page, without the last one's rows", async () => {
  const { switchingPage, run } = await buildScenario(41);
  await run(switchingPage, async () => {
    await screen.findByText('Member 1.');
    goTo('Page 3');
    await screen.findByText('Member 41.');
    goTo('Switch');
    expect(screen.queryByText('Member 41.')).toBeNull();
    await screen.findByText('Member 1.');
    expect(screen.getByText('Showing 1–20 of 40')).toBeTruthy();
  });
});

it('returning to a list opens the page it was left on', async () => {
  const { switchingPage, run } = await buildScenario(41);
  await run(switchingPage, async () => {
    await screen.findByText('Member 1.');
    goTo('Page 3');
    await screen.findByText('Showing 41–41 of 41');
    await waitFor(() => expect(JSON.stringify(window.history.state)).toContain('"page":3'));
    goTo('Switch');
    await screen.findByText('Showing 1–20 of 40');
    goTo('Switch');
    await screen.findByText('Showing 41–41 of 41');
  });
});

it('at 10 rows per page, removing row 21 leaves the first page in reach', async () => {
  const { membersPage, run } = await buildScenario(21);
  await run(membersPage, async () => {
    await screen.findByText('Member 1.');
    showRowsPerPage(10);
    await screen.findByText('Showing 1–10 of 21');
    goTo('Last page');
    await removeMember(21);
    await screen.findByText('Showing 11–20 of 20');
    goTo('Page 1');
    await screen.findByText('Member 1.');
  });
});

it('10 rows per page carries over to a list of 15, whose last rows stay in reach', async () => {
  const { switchingPage, run } = await buildScenario(41, 15);
  await run(switchingPage, async () => {
    await screen.findByText('Member 1.');
    showRowsPerPage(10);
    await screen.findByText('Showing 1–10 of 41');
    goTo('Switch');
    await screen.findByText('Showing 1–10 of 15');
    goTo('Page 2');
    await screen.findByText('Member 15.');
  });
});

it('showing more rows keeps the choice in reach, and coming back opens the same page', async () => {
  const { membersPage, run } = await buildScenario(21);
  const ReopeningPage = () => {
    const [isOpen, setIsOpen] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setIsOpen(!isOpen)}>
          Toggle
        </button>
        {isOpen && membersPage}
      </>
    );
  };
  await run(<ReopeningPage />, async () => {
    await screen.findByText('Member 1.');
    showRowsPerPage(50);
    await screen.findByText('Member 21.');
    showRowsPerPage(10);
    await waitFor(() => expect(screen.queryByText('Member 21.')).toBeNull());
    goTo('Page 3');
    await screen.findByText('Showing 21–21 of 21');
    await waitFor(() => expect(JSON.stringify(window.history.state)).toContain('"page":3'));
    goTo('Toggle');
    goTo('Toggle');
    await screen.findByText('Showing 21–21 of 21');
  });
});

it('a search starts on page 1 of what it finds, without the rows from before it', async () => {
  const { searchableMembers, run } = await buildScenario(41);
  await run(searchableMembers, async () => {
    await screen.findByText('Showing 1–20 of 41');
    goTo('Page 3');
    await screen.findByText('Member 41.');
    fireEvent.change(screen.getByLabelText('Search members'), { target: { value: 'Member 1' } });
    expect(screen.queryByText('Member 41.')).toBeNull();
    await screen.findByText('Member 19.');
    expect(screen.queryByText('Member 2.')).toBeNull();
    expect(screen.queryByText(/Showing/)).toBeNull();
  });
});
