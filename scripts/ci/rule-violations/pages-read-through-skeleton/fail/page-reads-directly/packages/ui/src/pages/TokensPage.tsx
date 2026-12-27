import { useQuery } from '@tanstack/react-query';

export const TokensPage = () => {
  const { data } = useQuery(tokensQuery);
  return <Table data={data ?? []} />;
};
