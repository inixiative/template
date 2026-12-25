import { useSuspenseInfiniteQuery as read } from '@tanstack/react-query';

export const MembersCard = () => <List items={read(membersQuery).data.pages.flat()} />;
