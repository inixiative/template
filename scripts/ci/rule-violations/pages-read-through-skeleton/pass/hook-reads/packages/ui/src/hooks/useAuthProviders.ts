import { useQuery } from '@tanstack/react-query';

export const useAuthProviders = () => useQuery(authProvidersQuery).data ?? [];
