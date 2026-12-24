import { useQueryClient } from '@tanstack/react-query';

// useQuery would leave loading and failure to this page
export const TokensPage = () => {
  const queryClient = useQueryClient();
  return (
    <Skeleton query={tokensQuery}>
      {(tokens) => <Table data={tokens ?? []} onRefresh={() => queryClient.invalidateQueries()} />}
    </Skeleton>
  );
};
