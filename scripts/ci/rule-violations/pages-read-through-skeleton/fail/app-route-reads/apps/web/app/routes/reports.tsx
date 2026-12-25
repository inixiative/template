import { useQueries } from '@tanstack/react-query';

export const Reports = () => useQueries({ queries: reportQueries }).map(({ data }) => data?.title);
