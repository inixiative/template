import { useQueryClient } from '@tanstack/react-query';

export const TokensPage = () => {
  /* the tokens */ const { data } = useQuery(tokensQuery);
  return <Table data={data ?? []} />;
};
