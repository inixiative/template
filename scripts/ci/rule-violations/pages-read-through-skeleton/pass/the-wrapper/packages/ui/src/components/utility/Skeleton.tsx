import { useQuery } from '@tanstack/react-query';

export const Skeleton = ({ query, children }) => children(useQuery(query).data);
